-- Tests des migrations : RLS, création d'atelier, sync_push (fusion + conflits de montants).
\set ON_ERROR_STOP on
begin;
set local role authenticated;
-- utilisateur A crée son atelier
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111"}', true);
select (public.creer_atelier('Atelier Ngono', 'Yaoundé', 'Ngono') ->> 'slug_public') = 'ngono' as slug_ok \gset
\if :slug_ok
\else
  \echo 'ECHEC slug'; select 1/0;
\endif
select public.current_atelier_id() as a \gset
-- push d'un client puis d'une commande et d'un paiement
select jsonb_array_length(public.sync_push(jsonb_build_array(
  jsonb_build_object('table','client','base_fua',null,'row', jsonb_build_object(
    'id','aaaaaaaa-0000-4000-8000-000000000001','atelier_id', :'a','nom','Abena Clarisse','civilite','Mme','telephone','+237677123456','genre','F','couleur_avatar','#155E4A',
    'created_at','2026-12-02T08:00:00Z','updated_at','2026-12-02T08:00:00Z','version',1,'field_updated_at', '{}'::jsonb)),
  jsonb_build_object('table','commande','base_fua',null,'row', jsonb_build_object(
    'id','cccccccc-0000-4000-8000-000000000001','atelier_id', :'a','numero','2026-048','client_id','aaaaaaaa-0000-4000-8000-000000000001','titre','Robe kaba',
    'description','Robe kaba, pagne wax bleu','date_remise','2026-12-14','prix_total',45000,'statut_index',3,'etapes','[]'::jsonb,
    'created_at','2026-12-02T08:00:00Z','updated_at','2026-12-02T08:00:00Z','version',1,'field_updated_at','{}'::jsonb)),
  jsonb_build_object('table','paiement','base_fua',null,'row', jsonb_build_object(
    'id','dddddddd-0000-4000-8000-000000000001','atelier_id', :'a','commande_id','cccccccc-0000-4000-8000-000000000001','type','acompte','montant',20000,
    'moyen','especes','statut','recu','date','2026-12-02','a_distance',false,
    'created_at','2026-12-02T08:00:00Z','updated_at','2026-12-02T08:00:00Z','version',1,'field_updated_at', jsonb_build_object('montant','2026-12-02T08:00:00Z')))
))) = 3 as push_ok \gset
\if :push_ok \else \echo 'ECHEC push'; select 1/0; \endif

-- appareil 1 change le montant (base = t0) → accepté
select public.sync_push(jsonb_build_array(jsonb_build_object('table','paiement','base_fua', jsonb_build_object('montant','2026-12-02T08:00:00Z'),
  'row', jsonb_build_object('id','dddddddd-0000-4000-8000-000000000001','atelier_id', :'a','montant',25000,'updated_at','2026-12-03T08:00:00Z','version',2,
  'field_updated_at', jsonb_build_object('montant','2026-12-03T08:00:00Z'))))) -> 0 ->> 'montant' = '25000' as m1 \gset
\if :m1 \else \echo 'ECHEC montant 1'; select 1/0; \endif
-- appareil 2 (même base t0) change aussi → conflit, pas d'écrasement
select public.sync_push(jsonb_build_array(jsonb_build_object('table','paiement','base_fua', jsonb_build_object('montant','2026-12-02T08:00:00Z'),
  'row', jsonb_build_object('id','dddddddd-0000-4000-8000-000000000001','atelier_id', :'a','montant',30000,'updated_at','2026-12-03T09:00:00Z','version',2,
  'field_updated_at', jsonb_build_object('montant','2026-12-03T09:00:00Z'))))) -> 0 as r2 \gset
select (:'r2'::jsonb ->> 'montant') = '25000' and jsonb_array_length(:'r2'::jsonb -> 'conflits') = 1 as conflit_ok \gset
\if :conflit_ok \else \echo 'ECHEC conflit'; select 1/0; \endif
-- champ ordinaire : dernière écriture gagne
select public.sync_push(jsonb_build_array(jsonb_build_object('table','client','base_fua', null,
  'row', jsonb_build_object('id','aaaaaaaa-0000-4000-8000-000000000001','atelier_id', :'a','notes','cliente fidèle','updated_at','2026-12-04T08:00:00Z','version',2,
  'field_updated_at', jsonb_build_object('notes','2026-12-04T08:00:00Z'))))) -> 0 ->> 'notes' = 'cliente fidèle' as lww \gset
\if :lww \else \echo 'ECHEC lww'; select 1/0; \endif

-- utilisateur B : son propre atelier, ne voit rien de A, ne peut pas écrire chez A
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222"}', true);
select public.creer_atelier('Atelier Ngono', 'Douala', 'Moukoko') ->> 'slug_public' <> 'ngono' as slug2 \gset
\if :slug2 \else \echo 'ECHEC slug unique'; select 1/0; \endif
select count(*) = 0 as isole from public.client \gset
\if :isole \else \echo 'ECHEC isolation'; select 1/0; \endif
savepoint s;
\set ON_ERROR_STOP off
select public.sync_push(jsonb_build_array(jsonb_build_object('table','client','base_fua',null,'row', jsonb_build_object(
    'id','aaaaaaaa-0000-4000-8000-000000000009','atelier_id', :'a','nom','Intrus','genre','F','couleur_avatar','#155E4A','updated_at','2026-12-02T08:00:00Z','version',1))));
\set ON_ERROR_STOP on
rollback to savepoint s;
select count(*) = 0 as intrus from public.client where nom = 'Intrus' \gset
\if :intrus \else \echo 'ECHEC intrusion'; select 1/0; \endif

-- membre de A : pas d'accès aux paiements
reset role;
insert into public.utilisateur (id, atelier_id, nom, role, initiales, couleur_avatar, auth_user_id)
  values (gen_random_uuid(), :'a', 'Bertrand M.', 'membre', 'BM', '#1B4F8F', '33333333-3333-4333-8333-333333333333');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333"}', true);
select (select count(*) from public.commande) = 1 and (select count(*) from public.paiement) = 0 as membre_ok \gset
\if :membre_ok \else \echo 'ECHEC membre'; select 1/0; \endif

-- membre : ne devient pas patron, ne supprime rien, ne change pas un prix
update public.utilisateur set role = 'patron' where auth_user_id = '33333333-3333-4333-8333-333333333333';
delete from public.client;
update public.client set deleted_at = now();
update public.commande set prix_total = 1, statut_index = 4;
select public.current_role_atelier() = 'membre'
  and (select count(*) from public.client where deleted_at is null) = 1
  and (select prix_total = 45000 and statut_index = 4 from public.commande) as membre_limite \gset
\if :membre_limite \else \echo 'ECHEC droits membre'; select 1/0; \endif

-- patron : modifie son atelier, pas son palier ; n'écrit ni abonnement ni lien de paiement
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111"}', true);
select public.sync_push(jsonb_build_array(jsonb_build_object('table','atelier','base_fua',null,'row', jsonb_build_object(
  'id', :'a','atelier_id', :'a','telephone','+237677001122','palier','pro','date_expiration','2099-01-01','updated_at','2099-01-01T00:00:00Z','version',9)))) is not null as pousse \gset
select palier = 'gratuit' and date_expiration is null and telephone = '+237677001122' as palier_ok from public.atelier \gset
\if :palier_ok \else \echo 'ECHEC palier'; select 1/0; \endif
savepoint s2;
\set ON_ERROR_STOP off
insert into public.abonnement (id, atelier_id, palier, montant, periode, statut) values (gen_random_uuid(), :'a', 'pro', 0, 'mensuel', 'actif');
\set ON_ERROR_STOP on
rollback to savepoint s2;
select count(*) = 0 as abo_ok from public.abonnement \gset
\if :abo_ok \else \echo 'ECHEC abonnement'; select 1/0; \endif
-- patron : ajoute un membre et supprime logiquement un client
select public.sync_push(jsonb_build_array(jsonb_build_object('table','utilisateur','base_fua',null,'row', jsonb_build_object(
  'id','eeeeeeee-0000-4000-8000-000000000001','atelier_id', :'a','nom','Aïcha','role','membre','initiales','A','couleur_avatar','#000','telephone','+237677009988',
  'created_at','2026-12-02T08:00:00Z','updated_at','2026-12-02T08:00:00Z','version',1)))) is not null as pousse \gset
update public.client set deleted_at = now();
select (select count(*) from public.utilisateur where nom = 'Aïcha') = 1 and (select count(*) from public.client where deleted_at is null) = 0 as patron_ok \gset
\if :patron_ok \else \echo 'ECHEC droits patron'; select 1/0; \endif
-- l'invitation fonctionne toujours
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444"}', true);
select public.rejoindre_atelier('eeeeeeee-0000-4000-8000-000000000001') ->> 'role' = 'membre' as invit_ok \gset
\if :invit_ok \else \echo 'ECHEC invitation'; select 1/0; \endif

-- hook JWT
reset role;
select (public.custom_access_token_hook('{"user_id":"11111111-1111-4111-8111-111111111111","claims":{}}') -> 'claims' ->> 'atelier_role') = 'patron' as hook_ok \gset
\if :hook_ok \else \echo 'ECHEC hook'; select 1/0; \endif
rollback;
\echo 'TOUS LES TESTS SQL PASSENT'
