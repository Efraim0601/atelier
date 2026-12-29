# L'OS de l'atelier

Application de gestion pour ateliers de couture (Cameroun) : clients, mensurations, commandes,
caisse, équipe, et paiement du solde à distance en mobile money. PWA installable, **100 % hors ligne**
(synchronisée au retour du réseau), APK Android via Capacitor. Écrans reproduits au pixel près depuis
`design/prototype/` (régression visuelle sur les 20 captures de `design/captures/`).

## Démarrer (5 commandes, aucun compte requis)

```bash
npm ci
```

```bash
cp .env.example .env
```

```bash
npm run dev:all
```

```bash
npm run seed
```

Puis ouvrez **http://localhost:5173/?demo=1** : atelier de démonstration « Atelier Ngono »
(Abena Clarisse, commande 2026-048, etc.), connecté en patronne. Ajoutez `&role=membre` pour la vue
du tailleur Bertrand. Sans `?demo=1`, l'écran Compte permet de créer son propre atelier
(en mode mock, l'atelier est créé localement et synchronisé avec le serveur mock).

`npm run dev:all` lance le serveur mock de synchro et de paiement (8787), l'app atelier (5173)
et la page publique de paiement (5174).

## Déployer la version web

```bash
npm run build:site
```

Puis déposer `dist-site/` sur https://app.netlify.com/drop, ou importer le dépôt dans Netlify / Vercel
(configuration fournie). Détails : `docs/RUNBOOK.md` §2.

## Tests

```bash
npm run check && npm test
```

```bash
npm run e2e
```

- `npm run check` : TypeScript strict + ESLint.
- `npm test` : Vitest (calculs métier à 100 % de couverture avec `npm run test:coverage`, fusion de
  synchro, moteur de synchro contre le serveur mock, rappels avec horloge simulée, export, handlers
  de paiement, tokens de couleur).
- `npm run e2e` : Playwright (démarre seul mock, web et public) — régression visuelle des 20 captures
  (seuil 1,5 %), parcours P1–P6 hors ligne, scénario de démo complet, paiement à distance de bout en bout.
- `npm run test:sql` : migrations + RLS sur un Postgres 16 jetable (binaires `postgresql` requis).

Navigateur Playwright absent ? `npx playwright install chromium`.

## Structure

```
apps/web        PWA atelier (React + Vite + Dexie), Service Worker, rappels locaux
apps/public     page publique de paiement /p/:slug/:numero?t=… (Preact, ~12 Ko gzip de JS)
apps/mobile     enveloppe Capacitor (npm run apk)
packages/core   modèle, calculs, fusion de synchro (100 % testé)
packages/payments  PaymentAdapter : Mock, Monetbil — choisi par PAYMENT_ADAPTER
packages/messages  modèles de messages WhatsApp
supabase/       migrations SQL (schéma, RLS, RPC de synchro), Edge Functions
tools/          serveur mock, tests SQL, génération d'icônes
docs/           DECISIONS, JOURNAL, BLOCAGES, TODO-PRODUIT, RUNBOOK
```

## Modes de synchro (`VITE_SYNC_MODE`)

- `mock` (défaut) : serveur local `tools/mock-server.ts`, même contrat que Supabase.
- `supabase` : projet distant (`VITE_SUPABASE_URL`, clé publishable). Déploiement : `docs/RUNBOOK.md`.
- `off` : base locale seule.

Le fournisseur de paiement se change uniquement via `PAYMENT_ADAPTER` (`mock` | `monetbil`).

## Aller plus loin

- Déploiement, variables, rotation des clés, sauvegardes : `docs/RUNBOOK.md`
- Choix d'implémentation et écarts justifiés : `docs/DECISIONS.md`
- Ce qui attend une décision produit : `docs/TODO-PRODUIT.md` ; blocages : `docs/BLOCAGES.md`
- Kit de départ d'origine : `docs/KIT-README.md`, `PROMPT.md`, `docs-cahier-des-charges.md`
