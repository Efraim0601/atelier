# Décisions techniques

Chaque décision prise sans pouvoir demander à l'humain est consignée ici (règle 4 du PROMPT).

## Stack (imposée par PROMPT §2)
- **PWA React 18 + TypeScript + Vite 8**, routage `react-router-dom` v6, **sans framework UI**.
- **Styles** : les chaînes de style inline du prototype sont recopiées **telles quelles** et converties à l'exécution
  par `css()` (`apps/web/src/ui/css.ts`, résultat mis en cache). Les valeurs hex/px du prototype apparaissent donc
  littéralement dans le code, sans approximation. `src/ui/tokens.ts` recense toutes les couleurs (vérifié par test).
- **Inter auto-hébergée** : fichiers statiques latin 400/500/600/700 de `@fontsource/inter` (mêmes instances que
  Google Fonts). Variante variable testée (opsz/wght) : écart visuel identique ou pire → statique retenue.
- **Dexie 4** (+ `dexie-react-hooks`, ~3 Ko) : une table par entité + `outbox` + `meta` + `blobs`.
- **Supabase** chargé à la demande (`import()`), hors du bundle initial ; utilisé seulement si `VITE_SYNC_MODE=supabase`.
- **Monorepo npm workspaces** ; les packages sont consommés en source TypeScript (pas d'étape de build).
- **Vitest 5**, **Playwright 1.63** (version du Chromium préinstallé), **pixelmatch** pour la régression visuelle.

## Synchro (PROMPT §5)
- Écriture unique `repo.write()` : Dexie + ligne d'outbox **dans la même transaction**.
- `SyncEngine` : push par lots de 50 lignes distinctes (la plus récente écriture de chaque ligne), purge de l'outbox
  **uniquement** des entrées accusées (seq ≤ seq envoyé), pull différentiel sur `synced_at` (horloge **serveur**,
  strictement croissante, posée par trigger) — jamais sur l'horloge du téléphone.
- **Fusion trois voies au niveau champ** (`packages/core/src/merge.ts`, miroir plpgsql `public.merge_row`) :
  chaque ligne porte `field_updated_at` ; le téléphone garde `base_fua` (horodatages connus du serveur).
  Champ ordinaire : la plus récente écriture gagne. Champ protégé (`paiement.montant`, `paiement.statut`,
  `commande.prix_total`) modifié des deux côtés depuis la base : la valeur en place est conservée, l'autre est
  consignée dans `conflits` → badge « à vérifier » sur la carte et le détail de la commande.
  Lors d'un conflit détecté au pull, la base locale du champ n'est **pas** avancée, pour que le serveur détecte
  aussi le conflit au push suivant (pas d'écrasement côté serveur).
- Clés étrangères Postgres `deferrable initially deferred` : l'ordre d'un lot n'importe pas.
- En dev/test, un **serveur mock** (`tools/mock-server.ts`) implémente le même contrat (push/pull + handlers des
  Edge Functions) avec la même fonction de fusion : tests de bout en bout sans compte Supabase.

## Conciliations prototype ↔ consignes
Le prototype est une maquette à données figées ; certaines valeurs ne peuvent pas être toutes vraies à la fois
avec des données réelles. Règle appliquée : **le visuel et les libellés du prototype gagnent ; les chiffres sont
calculés** (ils diffèrent alors de quelques pixels de la capture, sous le seuil de 1,5 %).
- **Tri de l'accueil** : PROMPT §7 demande « en retard d'abord, puis par date » ; la capture 01 montre
  « Demain » avant « En retard de 2 j ». Règle retenue : **proximité de l'échéance** — une commande en retard de
  N jours est classée comme une commande due dans N jours, et passe devant à égalité. Une commande en retard
  remonte donc au-dessus de tout ce qui est dû plus tard que son retard. Les livrées sont masquées de l'accueil.
- **Compteurs** (12 / 3 / 4), « 48 fiches », « 18 / 20 clients », « 1 utilisateur (mode solo) » : valeurs réelles
  de la base (la démo compte 6 clients et une équipe de 4). Tous les libellés restent ceux du prototype.
- **Caisse — barre du jour** : le prototype colore « sam. » alors que le 13 déc. 2026 est un dimanche ;
  la règle « barre du jour en jaune » est appliquée. Les montants de la semaine de démo reprennent les hauteurs du
  prototype (12/28/10/20/36/28/4 mille F = 138 000 F ; mer. 10 000 au lieu de 8 000 pour respecter le versement
  du 9 déc. affiché sur la commande).
- **Libellé court** : le prototype emploie « Robe kaba », « Costume », « Boubou brodé », « Chemises ×2 »
  (en-tête du détail, caisse, équipe). Ajout du champ `commande.titre` (déduit du 1er segment de la description à
  la création, modifiable). Carte d'accueil = 2 premiers segments de la description ; bloc « Modèle » du détail =
  segments suivants.
- **Civilité** (« Mme Abena Clarisse », « Mme Abena » dans les messages) : ajout de `client.civilite`.
  Fiches rattachées (« Mbarga Lucie (fille) · via Tchouta Rose ») : ajout de `client.parent_id` ; la liste des
  clients est alphabétique, chaque fiche rattachée suivant sa fiche parente (ordre du prototype).
- **Note vocale** liée au jeu de mesures ; la démo l'attache aux deux jeux d'Abena (les captures 03 et 03b
  l'affichent toutes deux).
- **Icône « Atelier »** : roue dentée sur l'accueil, soleil ailleurs, comme dans le prototype.
- **Badge d'étape du détail** : bleu fixe (`#E6EEF8`/`#1B4F8F`) quelle que soit l'étape, comme le prototype.
- **Messages** : ajout de la variable `{modele}` (« votre robe kaba ») et du type `livre` (message après
  « Livrée », texte du prototype). `{lien}` absent → reste visible « [lien] » (texte du prototype) tant qu'aucun
  lien de paiement n'a été généré.
- **Pastille d'état en ligne** : le prototype ne montre que « Hors ligne · N à synchroniser ». En ligne :
  « En ligne · N à synchroniser » / « En ligne · synchronisé » (pastille verte). Un tap force la synchro.
- **Charge d'un membre** : formule du PROMPT (tâches / 5, ocre > 60 %) ; « chargé » dès 40 %, sinon « dispo ».

## Recherche clients
Filtrage en mémoire sur la liste complète chargée depuis Dexie (normalisation accents/espaces/casse). Mesuré
< 5 ms pour 1 000 fiches (test `recherche.test.ts`), sous l'objectif de 50 ms ; un index Dexie de préfixes
n'apporterait rien à cette échelle et alourdirait chaque écriture.

## Notifications d'échéance
- **APK** : `@capacitor/local-notifications` (alarmes Android exactes, fonctionnent app fermée, hors ligne).
- **PWA** : le web n'offre pas de planification de notifications app fermée (Notification Triggers abandonnée).
  Planning dans IndexedDB, vérifié au démarrage, chaque minute app ouverte et par le Service Worker
  (`periodicsync`, Chrome Android installé). Limite documentée : sur PWA, un rappel peut arriver en retard si
  l'app n'a pas été ouverte — d'où la recommandation APK pour le pilote.

## Paiement
- **Monetbil** retenu comme second adaptateur (API REST simple : widget + placePayment + notification signée,
  documentation publique en français, Cameroun MTN/Orange). Détails de signature à confirmer avec le compte
  marchand (TODO-PRODUIT). `PAYMENT_ADAPTER=mock|monetbil` est l'unique point de choix (`createPaymentAdapter`).
- La logique serveur (lien, page publique, paiement, réconciliation idempotente, abonnement) est écrite une fois
  dans `supabase/functions/_shared/handlers.ts`, utilisée par les Edge Functions (Deno) et par le serveur mock (Node).

## Dépendances ajoutées (poids)
| Paquet | Pourquoi | Poids gzip approx. |
|---|---|---|
| react, react-dom 18 | imposé | ~45 Ko |
| react-router-dom 6 | imposé | ~20 Ko |
| dexie 4 + dexie-react-hooks | base locale imposée | ~30 Ko |
| workbox-precaching/routing | Service Worker (hors bundle principal) | SW uniquement |
| @supabase/supabase-js | back-end imposé, chargé à la demande | hors bundle initial |
| fflate | export ZIP côté client, chargé à la demande | ~8 Ko |
| @capacitor/core + local-notifications | notifications natives APK, chargés à la demande | hors bundle initial |

## Étape 3 — Commandes
- **Choix du jeu de mesures** (Nouvelle commande) : le prototype n'affiche que « Mesures liées : jeu « X » ». Un `<select>` natif transparent est posé sur cette ligne quand le client a plusieurs jeux : aucun élément visuel ajouté.
- **Feuille « Encaisser »** et **bandeau de conflit** : absents du prototype mais exigés par le cahier des charges (encaissement manuel, conflits de montant jamais écrasés). Ils reprennent strictement les styles existants (cartes blanches, bordures #E6E1D6/#D9D3C7, vert #155E4A, rouge #9A1F12/#FDECEA).
- **Retour à une étape passée** : tap sur une étape cochée → confirmation native (`window.confirm`), les étapes suivantes perdent leur horodatage.
- **Lien de paiement** : en ligne seulement ; il crée (ou réutilise) le lien actif puis ouvre le panneau WhatsApp avec le message « prête » (si l'étape est Prête) ou « relance solde », `{lien}` rempli. Hors ligne ou en blocage doux : message explicite sous les boutons.
- **Notifications natives** : le plugin Capacitor n'est importé que si `window.Capacitor.isNativePlatform()` — aucun chargement réseau côté PWA (l'import échouait hors ligne en dev).
- Tests unitaires en fuseau `Africa/Douala` (vitest.config.ts) : les rappels tombent à 8 h heure locale.

## Étape 4 — Caisse
- **Une ligne par client** dans « Qui me doit combien » (le prototype en montre une par client) : les restes de ses commandes s'additionnent, l'info affichée est celle de la commande au plus gros reste.
- **Vue Mois** : les barres deviennent hebdomadaires (S1…S5) et le libellé « Encaissé · décembre » reprend le mois courant.
- **Relance** : tap sur WhatsApp → si en ligne et hors blocage doux, le lien de paiement est créé (ou réutilisé) puis inséré dans le message `relance_solde` ; hors ligne, « [lien] » reste visible. Un enfant sans téléphone est relancé via le numéro du parent.

## Étape 5 — Abonnement et compte
- **« 1 utilisateur (mode solo) »** compte les **comptes qui se connectent** (patron + membres ayant rejoint par invitation). Les membres sans compte (apprenti sur le téléphone du patron, invitation en attente) restent assignables sans faire sortir du mode solo — c'est le cas de l'atelier de démo, cohérent avec la capture 09.
- **Paiement d'un palier** : tant que `PRIX_PALIERS` vaut `[PRIX]` (montant inconnu), aucun débit n'est lancé ; un message explicite s'affiche (docs/TODO-PRODUIT.md). Le libellé « annuel : 2 mois offerts » bascule mensuel ↔ annuel (10 × le mensuel). Le numéro débité est celui de l'atelier.
- **Compte** : écran absent du prototype, réduit à un formulaire (nom, votre nom, ville, téléphone) + e-mail/code en mode Supabase, dans les styles existants. Le cahier des charges (§ A) autorise « téléphone + code OTP, ou email » : l'OTP e-mail est retenu car il ne demande aucun fournisseur SMS payant. Lien d'invitation : `/compte?invitation=<id utilisateur>`.
- **Export** : ZIP local (JSON par table, `clients.csv` et `commandes.csv` au format Excel FR, médias locaux), généré hors ligne ; fflate chargé à la demande.

## Étape 6 — Paiement à distance
- **Preact** (alias `preact/compat`) pour la page publique : même code React, JS ramené de 49 à 12 Ko gzip, ce qui laisse de la marge sous le budget de 150 Ko (polices Inter comprises, ~97 Ko).
- **Bandeau d'URL** : il affiche l'URL réelle (`location.host + pathname`), comme le demande le prompt.
- **Bouton final de l'écran « Paiement reçu »** : « Voir côté atelier (solde mis à jour) » est un raccourci de démonstration du prototype, sans objet pour une cliente. Il est remplacé par « Écrire à l'atelier sur WhatsApp », dans le même style. La phrase « Votre robe vous attend à Mvog-Ada » n'apparaît que si la commande est prête, avec le premier mot du titre (« Vos chemises vous attendent » au pluriel).
- **Statut du paiement côté cliente** : interrogation de `status` toutes les 1,5 s (la page publique n'a pas de session, donc pas de Realtime sous RLS). Côté atelier : Realtime Supabase sur paiement, lien_paiement, abonnement et atelier, et SSE `/events` sur le serveur mock. Chaque événement déclenche une synchro.
- **Edge Functions** : Deno n'importe que sous `supabase/`, d'où la copie de `packages/payments/src` dans `supabase/functions/_shared/payments` par `scripts/sync-functions.mjs`. Un test vérifie que la copie reste identique. Les secrets serveur sont posés par `npm run db:push` via un fichier temporaire en 0600. La clé secrète est exposée aux fonctions sous `SB_SECRET_KEY`, car le préfixe `SUPABASE_` est réservé.

## Étape 7 — Équipe
- **Pastille « V1.1 · visible dès 2 membres »** : conservée telle quelle (texte du prototype).
- **Charge** : `chargeMembre` (tâches ÷ 5) ; les valeurs 70/35/20 du prototype ne sont pas dérivables du nombre de tâches (2/1/1). « 1 tâche » est accordé au singulier (le prototype écrit « 1 tâches »).
- **Titre des tâches** : titre de la commande sans quantité (« Chemises ×2 » → « Chemises ») + prénom du client ; l'étape affichée est l'étape réelle (Essomba est à « Reçue » dans les données de l'accueil, « Coupe » dans le prototype Équipe : l'accueil fait foi).
- **Bouton « Assigner « X » à… »** : X = la prochaine commande non assignée selon le tri de l'accueil (la plus urgente) ; masqué s'il n'y en a pas.
- **Vue tailleur côté patron** : aperçu de la vue du premier membre. Un membre connecté n'a pas les onglets de vue et voit uniquement ses tâches.
- **Navigation d'un membre** : 3 onglets (Commandes, Clients, « Mes tâches ») — le prototype ne montre que la barre du patron ; l'icône « assigner » existante est réutilisée.
- **Permissions côté app** : un membre ne voit ni Caisse ni Atelier, ni le bloc Paiement d'une commande ; il avance les étapes jusqu'à « Prête » (livraison réservée au patron). Côté serveur, la RLS interdit déjà paiements et caisse aux membres (tests SQL).
- **Ajout de membre** (« + Ajouter un membre », lien discret sous la liste) : fiche créée localement (assignable hors ligne) puis invitation WhatsApp `/compte?invitation=<id>` consommée par `rejoindre_atelier`.

## Étape 8 — Capacitor
- **Capacitor 8** plutôt que 9 : le CLI 9 exige Node ≥ 24, et Node 22 LTS est la version la plus répandue (et celle de ce serveur).
- **Icônes** : un seul dessin source (`apps/web/public/icon.svg`, vert #155E4A, règle crème, pastille ocre #D9822B, couleurs du prototype) rendu en PNG par Chromium (`node tools/gen-icons.mjs`) : 192, 512, 512 maskable (zone sûre 80 %), apple-touch-icon, lanceur Android 1024 et premier plan adaptatif. Écran de démarrage : fond #F5F2EC, icône au centre.
- Le dossier `apps/mobile/android/` est généré par `npm run apk` et ignoré par git (reproductible, pas de binaires dans le dépôt).

## Corrections du 2026-12-29
- **Champs réservés** (palier, slug, rattachement du compte ; prix et suppression pour un membre) : le trigger garde l'ancienne valeur sans erreur, car un refus bloquerait la file de synchro de l'appareil.
- **« [lien] »** reste visible dans l'aperçu (texte du prototype) mais la phrase est retirée du message envoyé.
- **Médias** : après envoi, la ligne référence `storage:<bucket>/<chemin>` ; les autres appareils téléchargent une fois puis gardent une copie locale.
- **Acompte** : réservé au patron à la création d'une commande, comme la caisse (la RLS refusait déjà le paiement d'un membre).
