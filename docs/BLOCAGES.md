# Blocages

## Déploiement Supabase distant — en attente des secrets
`SUPABASE_SECRET_KEY`, `SUPABASE_DB_PASSWORD` et `SUPABASE_ACCESS_TOKEN` ne sont pas fournis (et l'hôte
`*.supabase.co` n'est pas joignable depuis l'environnement de build). Conformément au PROMPT §11 :
- les migrations sont testées sur un **Postgres 16 local** avec un simulacre de l'environnement Supabase
  (`npm run test:sql` → `tools/pg/run.sh`) : schéma, RLS par atelier, rôle membre, hook JWT, `sync_push`
  (fusion + conflits de montants) ;
- l'app et les tests de bout en bout tournent contre le **serveur mock** (`npm run mock`), même contrat.
Pour déployer : renseigner `.env`, puis `npm run db:push` et `supabase functions deploy` (docs/RUNBOOK.md).

## Docker indisponible
`supabase start` (instance locale complète) nécessite Docker, absent de l'environnement de build. Remplacé par
le Postgres local + serveur mock ci-dessus.

## SDK Android absent
`npm run apk` détecte l'absence du SDK et affiche la marche à suivre (voir apps/mobile/README.md).

## Push GitHub refusé (403)
- `git push` vers `Efraim0601/atelier` renvoie 403 : l'application Claude GitHub n'a pas accès à ce dépôt pour cette organisation.
- Effet : les commits restent locaux sur `claude/upbeat-cori-4v55i6`, et la PR `build/mvp-v1` → `main` ne peut pas être ouverte.
- Déblocage (humain) : installer l'app Claude GitHub sur le dépôt (https://github.com/apps/claude/installations/select_target) ou reconnecter GitHub depuis les réglages claude.ai, puis relancer le push.
