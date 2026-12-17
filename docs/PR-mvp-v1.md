# build/mvp-v1 → main — L'OS de l'atelier, MVP v1

Construction complète selon `PROMPT.md` (séquence §9, étapes 1 à 9), un commit par étape.

## Régressions visuelles (390×844 @2x, seuil 1,5 %) — 20/20 vertes

| Capture | Écart | Capture | Écart |
|---|---|---|---|
| 01_accueil | 0,56 % | 05c_commande_prete | 1,20 % |
| 01b_accueil_retard | 0,27 % | 06_caisse | 0,82 % |
| 02_clients | 0,24 % | 07_equipe | 0,62 % |
| 02b_clients_recherche | 0,12 % | 07b_equipe_assign | 0,61 % |
| 03_mesures_femme | 0,64 % | 07c_equipe_tailleur | 0,66 % |
| 03b_mesures_homme | 0,63 % | 08_paiement | 0,46 % |
| 04_nouvelle | 0,23 % | 08b_paiement_momo | 0,46 % |
| 04b_nouvelle_acompte | 0,23 % | 08c_paiement_ok | 1,10 % |
| 05_commande | 0,74 % | 09_abonnement | 0,43 % |
| 05b_commande_wa | 1,13 % | 09b_abonnement_atelier | 0,66 % |

## Tests

- `npm run check` : TypeScript strict + ESLint, propres.
- `npm test` : 62 tests Vitest ; `packages/core` + `packages/messages` à 100 % (lignes, branches, fonctions).
- `npm run e2e` : 28 tests Playwright : 20 captures, P1–P6 hors ligne, scénario de démo complet
  (Abena → mesures → 45 000 / acompte 25 000 → étapes → lien → paiement mock → reste 0 → caisse),
  paiement à distance de bout en bout, création de compte + export + souscription.
- `npm run test:sql` : migrations + RLS sur Postgres 16 (isolation entre ateliers, conflit de montant, membre sans paiements).
- Lighthouse mobile (CPU ×4) : performance 97, accessibilité 100, bonnes pratiques 100, interactif en 2,4 s ;
  PWA 100. Budgets (`npm run budget`) : 113 Ko gzip de JS initial (web), 107 Ko au total (page publique).

## Écarts résiduels avec le prototype

Aucun écart sur les états capturés. Les choix là où le prototype ne disait rien, ou se contredisait,
sont tous dans `docs/DECISIONS.md` (par exemple : valeurs calculées plutôt que figées, comme
« 6 / 20 clients » au lieu de « 18 / 20 » ou la charge des membres ; écrans non prototypés construits
avec les seuls styles existants ; bouton de démo de l'écran « Paiement reçu »).

## Reste à faire hors code

- Déploiement Supabase distant : attend `SUPABASE_SECRET_KEY`, `SUPABASE_DB_PASSWORD` et
  `SUPABASE_ACCESS_TOKEN` (`npm run db:push`, voir `docs/RUNBOOK.md`).
- APK : nécessite un SDK Android (`npm run apk` prépare tout et indique la marche à suivre).
- Décisions produit : `docs/TODO-PRODUIT.md` (prix des paliers, agrégateur, SMS).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_013CwtBrA1q5UxQm37dTLWBZ
