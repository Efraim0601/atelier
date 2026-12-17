# Journal

| Date | Fait | Reste |
|---|---|---|
| 2026-12-17 | Étape 1 — squelette : monorepo, Vite + PWA, Inter, tokens, routes, Dexie + outbox, seed de démo, migrations + RLS (testées sur Postgres local), SyncEngine + tests offline/online/conflit, serveur mock, régression visuelle 01 (0,57 %). | Écrans 2 → 9. |
| 2026-12-17 | Étape 2 — Clients, Nouveau client, Mensurations (gabarits, champ perso, jeux, note vocale MediaRecorder, sauvegarde au blur) ; régressions 02 (0,24 %), 02b (0,12 %), 03 (0,64 %), 03b (0,63 %), 01b (0,27 %). | Commandes, Caisse. |
- 2026-12-17 · Étape 3 Commandes : Nouvelle commande (choix du jeu sur la ligne « Mesures liées »), détail (stepper, retour arrière confirmé, panneau WhatsApp selon l'étape, encaissement, lien de paiement, résolution de conflits), rappels J-2/J-1/J testés avec horloge simulée ; régressions 04 0,23 %, 04b 0,23 %, 05 0,74 %, 05b 1,13 %, 05c 1,20 % ; e2e P2/P3.
- 2026-12-17 · Étape 4 Caisse : encaissé semaine/mois, reste à recouvrer, barres par jour (semaine) ou par semaine (mois), « Qui me doit combien » (une ligne par client), relance WhatsApp avec lien de paiement créé à la volée si en ligne ; régression 06 0,82 %.
- 2026-12-17 · Étape 5 Abonnement + compte : écran Atelier (sauvegarde, synchro, export ZIP fflate, paliers `[PRIX]`, paiement OM/MoMo via chargeSubscription, relance J-3 avant expiration), création d'atelier (mock : locale ; Supabase : OTP e-mail + RPC creer_atelier / rejoindre_atelier), démo en un tap ; tests handlers paiement/abonnement, export ; régressions 09 0,43 %, 09b 0,66 % ; e2e P1.
