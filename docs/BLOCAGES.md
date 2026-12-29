# Blocages

## Déploiement Supabase distant — fait le 2026-12-17, reste la clé secrète et l'hébergement
Déployé via l'API de gestion Supabase (jeton injecté par le proxy de la session, jamais lu) :
- migrations `20261217000001…03` appliquées (historique aligné sur les noms de fichiers) : 11 tables sous RLS,
  RPC, hook JWT, Realtime sur 5 tables, buckets `photos`, `notes-vocales`, `logos` ;
- 5 Edge Functions actives (`payment-link`, `subscription-charge` avec JWT ; `public-order`, `pay-initiate`,
  `payment-webhook` sans JWT, comme `config.toml`).
Reste, côté humain :
- poser `SB_SECRET_KEY` (clé `sb_secret_…`) dans Edge Functions › Secrets ; d'ici là les fonctions retombent
  sur la clé `service_role` injectée par Supabase ;
- héberger `dist-site/` (`npm run build:site`, RUNBOOK §2) ; `PUBLIC_PAY_URL` n'est plus nécessaire pour la version web ;
- dashboard : hook « Custom Access Token », e-mail OTP à 6 chiffres, URLs des sites (docs/RUNBOOK.md §1).

## Docker indisponible
`supabase start` (instance locale complète) nécessite Docker, absent de l'environnement de build. Remplacé par
le Postgres local + serveur mock ci-dessus.

## SDK Android absent
`npm run apk` détecte l'absence du SDK et affiche la marche à suivre (voir apps/mobile/README.md).

## Push GitHub refusé (403)
- `git push` vers `Efraim0601/atelier` renvoie 403 : l'application Claude GitHub n'a pas accès à ce dépôt pour cette organisation.
- Effet : les commits restent locaux sur `claude/upbeat-cori-4v55i6`, et la PR `build/mvp-v1` → `main` ne peut pas être ouverte.
- Déblocage (humain) : installer l'app Claude GitHub sur le dépôt (https://github.com/apps/claude/installations/select_target) ou reconnecter GitHub depuis les réglages claude.ai, puis relancer le push.
