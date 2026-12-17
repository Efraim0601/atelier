-- L'OS de l'atelier — schéma initial.
-- Même modèle que Dexie (packages/core/src/types.ts). Montants en entiers FCFA.
-- Colonnes communes : id (uuid client), atelier_id, created_at, updated_at, deleted_at,
-- version, field_updated_at (fusion champ par champ), conflits, synced_at (curseur serveur).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tables
create table public.atelier (
  id uuid primary key,
  atelier_id uuid not null,
  nom text not null,
  logo_url text,
  ville text not null default '',
  quartier text,
  telephone text,
  devise text not null default 'XAF' check (devise = 'XAF'),
  palier text not null default 'gratuit' check (palier in ('gratuit','atelier','pro')),
  date_expiration date,
  slug_public text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp(),
  check (atelier_id = id)
);

create table public.utilisateur (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  nom text not null,
  telephone text,
  role text not null check (role in ('patron','membre')),
  fonction text,
  initiales text not null,
  couleur_avatar text not null,
  auth_user_id uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);

create table public.client (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  nom text not null,
  civilite text,
  telephone text check (telephone is null or telephone ~ '^\+[0-9]{8,15}$'),
  genre text not null check (genre in ('F','H','E')),
  notes text,
  couleur_avatar text not null,
  parent_id uuid references public.client(id) deferrable initially deferred,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);

create table public.jeu_mesures (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  client_id uuid not null references public.client(id) deferrable initially deferred,
  gabarit text not null check (gabarit in ('F','H','E')),
  titre text not null,
  champs jsonb not null default '[]'::jsonb,
  note_vocale_url text,
  note_vocale_duree_s integer,
  note_vocale_legende text,
  date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);

create table public.commande (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  numero text not null check (numero ~ '^[0-9]{4}-[0-9]{3,}$'),
  client_id uuid not null references public.client(id) deferrable initially deferred,
  titre text not null,
  description text not null default '',
  photo_modele_url text,
  photo_tissu_url text,
  jeu_mesures_id uuid references public.jeu_mesures(id) deferrable initially deferred,
  date_remise date not null,
  prix_total integer not null check (prix_total >= 0),
  statut_index integer not null default 0 check (statut_index >= 0),
  assigne_a uuid references public.utilisateur(id) deferrable initially deferred,
  etapes jsonb not null default '[]'::jsonb,
  livree_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp(),
  unique (atelier_id, numero)
);

create table public.etapes_atelier (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  etapes jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);

create table public.paiement (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  commande_id uuid not null references public.commande(id) deferrable initially deferred,
  type text not null check (type in ('acompte','versement','solde')),
  montant integer not null check (montant >= 0),
  moyen text not null check (moyen in ('especes','om','momo','lien')),
  statut text not null check (statut in ('recu','en_attente','echoue')),
  ref_transaction text,
  date date not null,
  a_distance boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);
create unique index paiement_ref_unique on public.paiement(ref_transaction) where ref_transaction is not null;

create table public.depense (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  commande_id uuid not null references public.commande(id) deferrable initially deferred,
  libelle text not null,
  montant integer not null check (montant >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);

create table public.modele_message (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  type text not null check (type in ('confirmation','pret','rappel_essayage','relance_solde','etape','livre')),
  texte text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);

create table public.abonnement (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  palier text not null check (palier in ('gratuit','atelier','pro')),
  montant integer not null default 0,
  periode text not null check (periode in ('mensuel','annuel')),
  statut text not null check (statut in ('en_attente','actif','echoue','expire')),
  ref_paiement text,
  debut date,
  fin date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);

create table public.lien_paiement (
  id uuid primary key,
  atelier_id uuid not null references public.atelier(id) deferrable initially deferred,
  commande_id uuid not null references public.commande(id) deferrable initially deferred,
  token text not null unique check (length(token) >= 24),
  montant integer not null,
  statut text not null check (statut in ('actif','paye','expire')),
  expire_le timestamptz not null,
  adapter text not null,
  ref_externe text,
  url text not null,
  moyen_choisi text,
  telephone_payeur text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  field_updated_at jsonb not null default '{}'::jsonb,
  conflits jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default clock_timestamp()
);

-- index de synchro différentielle
do $$
declare t text;
begin
  foreach t in array array['atelier','utilisateur','client','jeu_mesures','commande','etapes_atelier','paiement','depense','modele_message','abonnement','lien_paiement'] loop
    execute format('create index %I on public.%I (atelier_id, synced_at)', t || '_sync_idx', t);
  end loop;
end $$;

-- synced_at strictement croissant à chaque écriture (curseur du pull)
create or replace function public.touch_synced_at() returns trigger language plpgsql as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['atelier','utilisateur','client','jeu_mesures','commande','etapes_atelier','paiement','depense','modele_message','abonnement','lien_paiement'] loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.touch_synced_at()', t || '_synced_at', t);
  end loop;
end $$;
