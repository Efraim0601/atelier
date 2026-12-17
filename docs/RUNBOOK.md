# Runbook — exploitation

## 1. Supabase (projet `os-atelier`, ref `pobmfjsjcpdtarcyfcfz`, eu-west-1)

Prérequis dans `.env` (jamais commité) : `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`,
`SUPABASE_SECRET_KEY` (clé `sb_secret_…`, Settings › API Keys), et pour la production
`PAYMENT_ADAPTER`, `PAYMENT_WEBHOOK_SECRET`, `MONETBIL_SERVICE_KEY` / `MONETBIL_SERVICE_SECRET`, `PUBLIC_PAY_URL`.

```bash
npm run db:push
```

Cette commande :
1. lie le projet (`supabase link`) et applique `supabase/migrations/*` (`supabase db push`) :
   schéma, index de synchro, triggers `synced_at`, RLS par atelier, RPC `sync_push` / `creer_atelier` /
   `rejoindre_atelier`, hook JWT `custom_access_token_hook`, buckets Storage, publication Realtime ;
2. copie `packages/payments` sous `supabase/functions/_shared/payments` ;
3. pose les secrets des fonctions (`supabase secrets set --env-file`, fichier temporaire 0600) ;
4. déploie les Edge Functions `payment-link`, `public-order`, `pay-initiate`, `payment-webhook`,
   `subscription-charge`.

Réglages à faire une fois dans le dashboard (non scriptables sans droits d'administration) :
- **Auth › Hooks** : activer « Custom Access Token » → `public.custom_access_token_hook`.
- **Auth › Email** : OTP à 6 chiffres (modèle d'e-mail « Magic link » contenant `{{ .Token }}`).
- **Auth › URL configuration** : `Site URL` = URL de `apps/web`, et ajouter l'URL de `apps/public`.
- Ne jamais modifier facturation, membres ou suppression du projet.

Tests locaux équivalents sans Docker : `npm run test:sql` (Postgres 16 jetable).

## 2. Hébergement statique (Cloudflare Pages, Netlify ou Vercel)

| Site | Commande de build | Dossier publié | Réécriture SPA |
|---|---|---|---|
| `apps/web` | `npm ci && npm run build -w apps/web` | `apps/web/dist` | `/*` → `/index.html` |
| `apps/public` | `npm ci && npm run build -w apps/public` | `apps/public/dist` | `/p/*` → `/index.html` (fichier `_redirects` fourni) |

Variables de build (publiques) :
`VITE_SYNC_MODE=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_PUBLIC_PAY_URL`
(URL de `apps/public`) ; pour `apps/public` : `VITE_API_MODE=supabase` + les deux variables Supabase.

En-têtes conseillés : `Cache-Control: no-cache` sur `index.html` et `sw.js`, cache long sur `/assets/*` et
`/fonts/*` (noms versionnés). Netlify : `_headers` ; Cloudflare Pages : idem ; Vercel : `vercel.json`.

## 3. Paiement mobile money

- `PAYMENT_ADAPTER=mock` : confirmation simulée après 3 s (démo, recette).
- `PAYMENT_ADAPTER=monetbil` : renseigner `MONETBIL_SERVICE_KEY/SECRET` ; URL de notification à déclarer
  chez Monetbil : `https://pobmfjsjcpdtarcyfcfz.supabase.co/functions/v1/payment-webhook`.
- La réconciliation est idempotente (référence de transaction unique) : un webhook rejoué ne crée pas
  de second paiement.

## 4. Rotation des clés

- **Clé secrète** (`sb_secret_…`) : en créer une nouvelle (Settings › API Keys), mettre à jour `.env`
  et relancer `npm run db:push` (re-pose `SB_SECRET_KEY` aux fonctions), puis révoquer l'ancienne.
- **Clé publishable** : nouvelle clé → variables de build des deux sites → redéployer → révoquer l'ancienne.
  Les PWA installées récupèrent le nouveau build au prochain lancement (Service Worker `autoUpdate`).
- **Mot de passe DB / access token** : régénérer dans le dashboard, mettre à jour `.env` et les secrets CI.
- **Secret de webhook** : changer chez l'agrégateur et dans `PAYMENT_WEBHOOK_SECRET` en même temps.

## 5. Sauvegardes

- Plan Free : pas de PITR. Sauvegarde logique quotidienne recommandée :
  `supabase db dump --project-ref pobmfjsjcpdtarcyfcfz -f backup-$(date +%F).sql` (tâche planifiée hors du
  dépôt, fichiers chiffrés et conservés 30 jours). Storage : `supabase storage cp -r ss:///photos ./photos`.
- Côté ateliers : chaque appareil garde une copie complète (IndexedDB) et « Exporter mes données » produit
  un ZIP (JSON + CSV + médias) lisible sans l'application.
- Restauration : `psql "$DATABASE_URL" -f backup.sql` sur un projet neuf, puis `npm run db:push` pour les fonctions.

## 6. APK Android

```bash
npm run apk
```

Nécessite `ANDROID_HOME` (SDK) et un JDK 21 ; sinon le projet est préparé et la marche à suivre s'affiche.
