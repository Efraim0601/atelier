-- Sécurité par ligne (isolation stricte par atelier) + RPC de synchro.

-- Atelier courant : claim `atelier_id` du JWT (hook custom_access_token_hook),
-- sinon déduit du lien utilisateur ↔ auth.uid().
create or replace function public.current_atelier_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    nullif(auth.jwt() ->> 'atelier_id', '')::uuid,
    (select u.atelier_id from public.utilisateur u where u.auth_user_id = auth.uid() and u.deleted_at is null limit 1)
  )
$$;

create or replace function public.current_role_atelier() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    nullif(auth.jwt() ->> 'atelier_role', ''),
    (select u.role from public.utilisateur u where u.auth_user_id = auth.uid() and u.deleted_at is null limit 1)
  )
$$;

-- Hook Supabase Auth (à activer : Authentication → Hooks → Custom access token).
create or replace function public.custom_access_token_hook(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  claims jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  u record;
begin
  select atelier_id, role into u from public.utilisateur
   where auth_user_id = (event ->> 'user_id')::uuid and deleted_at is null limit 1;
  if found then
    claims := claims || jsonb_build_object('atelier_id', u.atelier_id, 'atelier_role', u.role);
  end if;
  return jsonb_set(event, '{claims}', claims);
end $$;

-- Politiques : lecture/écriture limitées à l'atelier du JWT.
-- Caisse et abonnement (paiement, depense, abonnement, lien_paiement) : patron uniquement.
do $$
declare t text;
begin
  foreach t in array array['atelier','utilisateur','client','jeu_mesures','commande','etapes_atelier','modele_message'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (atelier_id = public.current_atelier_id()) with check (atelier_id = public.current_atelier_id())', t || '_atelier', t);
  end loop;
  foreach t in array array['paiement','depense','abonnement','lien_paiement'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (atelier_id = public.current_atelier_id() and public.current_role_atelier() = ''patron'') with check (atelier_id = public.current_atelier_id() and public.current_role_atelier() = ''patron'')', t || '_patron', t);
  end loop;
end $$;

-- Un membre ne peut pas modifier l'atelier ni les rôles.
create policy atelier_patron_maj on public.atelier as restrictive for update to authenticated
  using (public.current_role_atelier() = 'patron');

-- ---------------------------------------------------------------- fusion champ par champ
-- Miroir de packages/core/src/merge.ts (testé à l'identique par tools/pg-test.sh).
create or replace function public.champs_proteges(p_table text) returns text[]
language sql immutable as $$
  select case p_table
    when 'paiement' then array['montant','statut']
    when 'commande' then array['prix_total']
    else array[]::text[] end
$$;

create or replace function public.merge_row(p_table text, courant jsonb, entrant jsonb, base jsonb)
returns jsonb language plpgsql immutable as $$
declare
  meta text[] := array['id','atelier_id','created_at','updated_at','version','field_updated_at','conflits','base_fua','synced_at'];
  proteges text[] := public.champs_proteges(p_table);
  res jsonb := courant;
  fua jsonb := coalesce(courant -> 'field_updated_at', '{}'::jsonb);
  conflits jsonb := coalesce(courant -> 'conflits', '[]'::jsonb);
  nouveaux int := 0;
  f text;
  t_e text;
  t_c text;
  b text;
  e_change boolean;
  c_change boolean;
begin
  if courant is null then
    return entrant;
  end if;
  for f in select jsonb_object_keys(entrant) loop
    continue when f = any(meta);
    t_e := coalesce(entrant -> 'field_updated_at' ->> f, entrant ->> 'updated_at');
    t_c := coalesce(courant -> 'field_updated_at' ->> f, courant ->> 'updated_at');
    if (courant -> f) is not distinct from (entrant -> f) then
      if t_e > t_c then fua := fua || jsonb_build_object(f, t_e); end if;
      continue;
    end if;
    if f = any(proteges) then
      b := base ->> f;
      e_change := b is null or t_e <> b;
      c_change := b is null or t_c <> b;
      if e_change and c_change then
        conflits := conflits || jsonb_build_array(jsonb_build_object(
          'champ', f, 'local', entrant -> f, 'distant', courant -> f, 'detecte_le', greatest(t_e, t_c)));
        nouveaux := nouveaux + 1;
        continue;
      end if;
      if not e_change then continue; end if;
      res := res || jsonb_build_object(f, entrant -> f);
      fua := fua || jsonb_build_object(f, t_e);
      continue;
    end if;
    if t_e > t_c then
      res := res || jsonb_build_object(f, entrant -> f);
      fua := fua || jsonb_build_object(f, t_e);
    end if;
  end loop;
  -- conflits apportés par l'entrant (dédoublonnés)
  conflits := (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from jsonb_array_elements(conflits || coalesce(entrant -> 'conflits', '[]'::jsonb)) x);
  res := res || jsonb_build_object(
    'field_updated_at', fua,
    'conflits', conflits,
    'version', greatest((courant ->> 'version')::int, (entrant ->> 'version')::int) + case when nouveaux > 0 or res <> courant then 1 else 0 end,
    'updated_at', greatest(courant ->> 'updated_at', entrant ->> 'updated_at'));
  return res;
end $$;

-- Push de l'outbox : items = [{table, row, base_fua}], fusion puis upsert. Respecte la RLS
-- (security invoker). Renvoie les lignes fusionnées pour mise à jour locale.
create or replace function public.sync_push(items jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  it jsonb;
  t text;
  courant jsonb;
  fusion jsonb;
  cols text;
  sortie jsonb := '[]'::jsonb;
  ligne jsonb;
  autorisees text[] := array['atelier','utilisateur','client','jeu_mesures','commande','etapes_atelier','paiement','depense','modele_message','abonnement','lien_paiement'];
begin
  for it in select * from jsonb_array_elements(items) loop
    t := it ->> 'table';
    if not (t = any(autorisees)) then
      raise exception 'table non synchronisable: %', t;
    end if;
    if (it -> 'row' ->> 'atelier_id')::uuid is distinct from public.current_atelier_id() then
      raise exception 'atelier_id invalide' using errcode = '42501';
    end if;
    execute format('select to_jsonb(x) from public.%I x where id = $1 for update', t) into courant using (it -> 'row' ->> 'id')::uuid;
    fusion := public.merge_row(t, courant, (it -> 'row') - 'base_fua' - 'synced_at', it -> 'base_fua');
    select string_agg(format('%I', c.column_name), ',') into cols
      from information_schema.columns c
     where c.table_schema = 'public' and c.table_name = t and c.column_name <> 'synced_at' and fusion ? c.column_name;
    execute format(
      'insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)
       on conflict (id) do update set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1))
       returning to_jsonb(%1$I.*)', t, cols)
      into ligne using fusion;
    sortie := sortie || jsonb_build_array(ligne);
  end loop;
  return sortie;
end $$;

grant execute on function public.sync_push(jsonb) to authenticated;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;

-- Première connexion : création de l'atelier et du patron lié au compte Auth.
create or replace function public.creer_atelier(p_nom text, p_ville text, p_nom_patron text default 'Patron')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a uuid := gen_random_uuid();
  slug text;
  existant uuid;
begin
  if auth.uid() is null then raise exception 'non authentifié'; end if;
  select atelier_id into existant from public.utilisateur where auth_user_id = auth.uid();
  if existant is not null then
    return jsonb_build_object('atelier_id', existant);
  end if;
  slug := regexp_replace(lower(translate(p_nom, 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc')), '[^a-z0-9]+', '-', 'g');
  slug := trim(both '-' from regexp_replace(slug, '^atelier-', ''));
  if slug = '' then slug := 'atelier'; end if;
  if exists (select 1 from public.atelier where slug_public = slug) then
    slug := slug || '-' || substr(replace(a::text, '-', ''), 1, 5);
  end if;
  insert into public.atelier (id, atelier_id, nom, ville, slug_public) values (a, a, p_nom, p_ville, slug);
  insert into public.utilisateur (id, atelier_id, nom, role, fonction, initiales, couleur_avatar, auth_user_id)
    values (gen_random_uuid(), a, p_nom_patron, 'patron', 'Patron', upper(left(p_nom_patron, 1)), '#155E4A', auth.uid());
  return jsonb_build_object('atelier_id', a, 'slug_public', slug);
end $$;
grant execute on function public.creer_atelier(text, text, text) to authenticated;

-- Invitation d'un membre : le patron crée la ligne utilisateur (auth_user_id null) ;
-- le membre la revendique à sa première connexion avec le jeton d'invitation (son id).
create or replace function public.rejoindre_atelier(p_invitation uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u record;
begin
  if auth.uid() is null then raise exception 'non authentifié'; end if;
  update public.utilisateur set auth_user_id = auth.uid(), updated_at = now(), version = version + 1
   where id = p_invitation and auth_user_id is null and deleted_at is null
   returning atelier_id, role into u;
  if not found then raise exception 'invitation invalide'; end if;
  return jsonb_build_object('atelier_id', u.atelier_id, 'role', u.role);
end $$;
grant execute on function public.rejoindre_atelier(uuid) to authenticated;

-- Temps réel (paiement reçu → app atelier)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.paiement, public.lien_paiement, public.commande, public.abonnement, public.atelier;
  end if;
end $$;
