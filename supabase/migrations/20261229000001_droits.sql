-- Durcissement des droits des clients de l'API (rôle `authenticated`).
-- Les fonctions SECURITY DEFINER (creer_atelier, rejoindre_atelier) et les Edge Functions (service_role)
-- ne sont pas concernées : current_user y est différent de `authenticated`.

-- Équipe : seul le patron ajoute ou modifie un utilisateur (un membre ne change pas son propre rôle).
create policy utilisateur_patron_ajout on public.utilisateur as restrictive for insert to authenticated
  with check (public.current_role_atelier() = 'patron');
create policy utilisateur_patron_maj on public.utilisateur as restrictive for update to authenticated
  using (public.current_role_atelier() = 'patron') with check (public.current_role_atelier() = 'patron');

-- Abonnement et liens de paiement : écrits uniquement par le serveur.
do $$
declare t text;
begin
  foreach t in array array['abonnement','lien_paiement'] loop
    execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (false)', t || '_serveur_ajout', t);
    execute format('create policy %I on public.%I as restrictive for update to authenticated using (false)', t || '_serveur_maj', t);
  end loop;
  -- L'app supprime logiquement (deleted_at) : aucune suppression physique par l'API.
  foreach t in array array['atelier','utilisateur','client','jeu_mesures','commande','etapes_atelier','paiement','depense','modele_message','abonnement','lien_paiement'] loop
    execute format('create policy %I on public.%I as restrictive for delete to authenticated using (false)', t || '_sans_suppression', t);
  end loop;
end $$;

-- Champs réservés : la valeur d'origine est gardée en silence, pour ne pas bloquer la file de synchro.
-- to_jsonb/jsonb_populate_record : une seule fonction pour toutes les tables.
create or replace function public.proteger_champs() returns trigger
language plpgsql set search_path = public as $$
declare
  champs text[] := '{}';
  garde jsonb;
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_table_name = 'atelier' then
    champs := array['palier','date_expiration','slug_public'];
  elsif tg_table_name = 'utilisateur' then
    champs := array['auth_user_id'];
  end if;
  if public.current_role_atelier() is distinct from 'patron' then
    champs := champs || array['deleted_at'];
    if tg_table_name = 'commande' then champs := champs || array['prix_total']; end if;
  end if;
  if tg_op = 'INSERT' then
    if tg_table_name = 'utilisateur' then new.auth_user_id := null; end if;
    return new;
  end if;
  select jsonb_object_agg(k, to_jsonb(old) -> k) into garde from unnest(champs) k where to_jsonb(old) ? k;
  if garde is not null then new := jsonb_populate_record(new, garde); end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['atelier','utilisateur','client','jeu_mesures','commande'] loop
    execute format('create trigger a_proteger_champs before insert or update on public.%I for each row execute function public.proteger_champs()', t);
  end loop;
end $$;
