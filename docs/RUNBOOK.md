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

## 2. Hébergement : un seul site (app + page de paiement)

```bash
npm run build:site
```

Produit `dist-site/` : l'app sur `/`, la page de paiement sur `/p/…`. Aucune variable n'est nécessaire
(valeurs publiques de `.env.example`, mode Supabase) ; une variable `VITE_*` définie chez l'hébergeur a priorité.

- **VPS Ubuntu/Debian** (ports 80 et 443 ouverts et libres) — `deploy/vps.sh` installe Caddy (HTTPS automatique),
  construit le site et affiche le lien. Sans domaine, l'adresse est `https://<ip>.sslip.io`. Relancer la même
  commande met à jour ; versions dans `/opt/atelier/versions`, configuration dans `/etc/caddy/conf.d/atelier.caddy`.
  `BRANCHE=…` choisit la branche déployée.
  Si 80/443 appartiennent à un **Caddy dans Docker**, le site tourne dans le conteneur `atelier-web` et un bloc
  `# >>> atelier` est ajouté au Caddyfile de ce proxy (sauvegardes dans `/opt/atelier/sauvegardes`). Si ce proxy est
  redéployé avec un nouveau Caddyfile, le bloc disparaît : relancer le script, ou l'ajouter au dépôt du proxy.

  ```bash
  curl -fsSL https://raw.githubusercontent.com/Efraim0601/atelier/claude/cool-cray-8n29a0/deploy/vps.sh -o vps.sh && sudo bash vps.sh
  ```
- **Netlify, sans Git** : déposer le dossier `dist-site` sur https://app.netlify.com/drop.
- **Netlify ou Vercel, avec Git** : importer le dépôt et choisir la branche ; `netlify.toml` / `vercel.json`
  donnent la commande et le dossier. Chaque push redéploie.
- **Cloudflare Pages** : commande `npm run build:site`, dossier `dist-site`. Un avertissement « Infinite loop »
  sur `/*` est normal : Pages sert déjà l'app sur toutes les routes.

Les liens de paiement prennent l'adresse du site où l'app est ouverte (`VITE_PUBLIC_PAY_URL=auto`).
Pour l'APK, ou si la page de paiement est sur un autre domaine, donner l'URL complète dans `VITE_PUBLIC_PAY_URL`.
Une fois l'URL connue, faire les réglages Auth du §1 (Site URL). L'envoi d'e-mails par défaut de Supabase est
réservé aux tests : configurer un SMTP (Auth › Emails › SMTP) avant d'ouvrir l'inscription.

## 3. Paiement mobile money

- `PAYMENT_ADAPTER` vide (défaut) : paiement en ligne désactivé, l'app l'indique au patron.
- `PAYMENT_ADAPTER=mock` (recette uniquement) : confirmation simulée après 3 s (démo, recette). **Aucun argent n'est encaissé** :
  ne pas envoyer de lien de paiement à de vrais clients dans ce mode.
- `PAYMENT_ADAPTER=monetbil` : renseigner `MONETBIL_SERVICE_KEY/SECRET` (les deux obligatoires) et les tarifs mensuels
  `PRIX_ATELIER` / `PRIX_PRO` (en F, vérifiés par le serveur) ; URL de notification à déclarer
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
