# PROMPT DE BUILD — « L'OS de l'atelier »

> À coller tel quel dans un agent de code (Claude Code, Codex, Cursor agent…) lancé **à la racine de ce dépôt**, sur un serveur Linux disposant de Node ≥ 20, Git, et d'un accès réseau aux registres npm.
> Le dépôt contient déjà : `PROMPT.md` (ce fichier), `docs-cahier-des-charges.md`, `design/prototype/*.dc.html` (sources exactes des 9 écrans) et `design/captures/*.png` (rendu attendu de chaque écran et de ses états).

---

## 0. Ta mission

Tu es l'unique développeur d'un SaaS de gestion pour ateliers de couture au Cameroun. Tu dois **coder l'application exactement telle qu'elle est prototypée** dans `design/prototype/`, écran par écran, pixel pour pixel et mot pour mot, puis la rendre réellement fonctionnelle (données persistantes, hors ligne, synchro, paiement mobile money) selon `docs-cahier-des-charges.md`.

Règles absolues :

1. **Le prototype est la source de vérité visuelle et textuelle.** Chaque écran, chaque libellé, chaque couleur, chaque taille, chaque icône, chaque état interactif des fichiers `.dc.html` doit se retrouver dans l'app. Quand le cahier des charges et le prototype divergent sur un détail d'interface, le prototype gagne. Quand le prototype ne couvre pas un comportement (règle métier, synchro, sécurité), le cahier des charges gagne.
2. **Offline-first réel.** Toute action CRUD fonctionne sans réseau ; la synchro se fait en arrière-plan. Ce n'est pas une option.
3. **Léger.** Cible : Android 8+, 2 Go de RAM, data chère. Pas de dépendance lourde sans justification écrite dans `docs/DECISIONS.md`.
4. **Aucun écran, aucun texte inventé.** Si une donnée manque (prix des paliers, nom de l'agrégateur), utilise la constante placeholder prévue (`[PRIX]`) et note-le dans `docs/TODO-PRODUIT.md`. Ne demande rien à l'utilisateur : décide, documente, avance.
5. **Tu travailles seul et sans supervision.** Tu commites à chaque étape terminée, tu fais tourner les tests avant chaque commit, tu ne t'arrêtes qu'à la fin de la séquence §9 ou sur un blocage que tu documentes dans `docs/BLOCAGES.md`.

---

## 1. Comment lire le prototype

Les fichiers `design/prototype/*.dc.html` sont des pages HTML autonomes au format « Design Component » :

- Le balisage à reproduire est dans `<x-dc>…</x-dc>`. Les styles sont **inline** : reprends-les tels quels (couleurs hex, tailles px, rayons, ombres, polices, espacements).
- `{{chemin}}` = valeur dynamique fournie par `renderVals()` dans le `<script type="text/x-dc">` en bas de fichier. `<sc-for list="{{items}}" as="x">` = boucle. `<sc-if value="{{cond}}">` = condition. `onClick="{{fn}}"` = gestionnaire.
- Le script en bas de chaque fichier contient **les données de démonstration et la logique d'état** (filtres, gabarits de mesures, étapes, calcul du reste à payer, assignation, paiement). Reproduis cette logique à l'identique ; remplace seulement les tableaux de données en dur par les données réelles de la base locale.
- Les `<a href="X.dc.html">` sont les **navigations** entre écrans : respecte-les (ex. carte commande → détail, bouton + → nouvelle commande, barre du bas → 4 onglets).
- `design/captures/` montre le rendu attendu à 390×844 (×2) pour chaque écran et chaque état. Compare visuellement ton rendu à ces captures (test de régression visuelle, §8).

Correspondance fichier → écran → route :

| Fichier | Écran | Route | États présents dans le prototype |
|---|---|---|---|
| `Main.dc.html` | Accueil — commandes | `/` | filtres Toutes / En cours / En retard / Prêtes |
| `Clients.dc.html` | Clients | `/clients` | recherche instantanée (nom ou numéro) |
| `Mensurations.dc.html` | Fiche client + mensurations | `/clients/:id` | gabarits Femme / Homme / Enfant, note vocale, champ perso |
| `NouvelleCommande.dc.html` | Nouvelle commande | `/commandes/nouvelle` | dates +3 j / +7 j / +14 j / Choisir, calcul reste et % acompte en direct |
| `Commande.dc.html` | Détail commande | `/commandes/:id` | stepper 7 étapes, panneau WhatsApp après changement d'étape, paiements, lien de paiement |
| `Caisse.dc.html` | Caisse | `/caisse` | Semaine / Mois, barres, restes à recouvrer, relance WhatsApp |
| `Equipe.dc.html` | Équipe & tâches | `/equipe` | Vue patron / Vue tailleur, assignation à un membre |
| `PaiementClient.dc.html` | Page publique client | `/p/:slugAtelier/:numCommande` (site public, sans compte) | Orange Money / MTN MoMo, état « Paiement reçu » |
| `Abonnement.dc.html` | Atelier & abonnement | `/atelier` | paliers Gratuit / Atelier / Pro, panneau de paiement du palier |

---

## 2. Stack imposée (décision prise — ne pas rediscuter)

Le prototype est en technologies web et doit être reproduit au pixel : on choisit la voie **PWA installable + APK via Capacitor**, la plus fidèle, la plus légère à outiller sur un serveur sans SDK Android, et conforme au §7 du cahier des charges (option PWA / « APK partageable »).

- **Front** : React 18 + TypeScript + Vite. Routage : `react-router`. Styles : **CSS modules ou style inline fidèle au prototype** — pas de framework UI, pas de Tailwind (les valeurs exactes du prototype doivent apparaître telles quelles). Police : Inter (auto-hébergée dans `public/fonts/`, pas de requête Google Fonts à l'exécution). Icônes : les SVG inline du prototype, extraits dans `src/ui/icons.tsx`.
- **Données locales (source de vérité immédiate)** : IndexedDB via **Dexie** avec une table par entité (§4) + une table `outbox` (file de synchro) + une table `meta`.
- **Back-end managé** : **Supabase** (Postgres + Auth OTP SMS/email + Storage + RLS). Schéma SQL dans `supabase/migrations/`, politiques RLS strictes par `atelier_id`. **Le projet existe déjà** : voir §11, ne pas en créer un autre.
- **Synchro** : push de l'outbox + pull différentiel par `updated_at` (voir §5).
- **PWA** : `vite-plugin-pwa`, cache des assets, fonctionnement 100 % hors ligne après première visite. **Notifications locales** d'échéance via Service Worker + API Notifications ; sur APK, via le plugin Capacitor Local Notifications.
- **APK** : projet **Capacitor** (`apps/mobile`) enveloppant le build web ; script `npm run apk` qui produit l'APK debug quand le SDK Android est présent, et qui sinon affiche clairement comment le produire (ne bloque pas le reste).
- **Paiement** : module `packages/payments` avec une interface `PaymentAdapter` unique (§6) et deux implémentations : `MockAdapter` (tests, démo) et `MonetbilAdapter` (ou CamPay si la doc est plus accessible — documente le choix). Webhook de réconciliation en **Supabase Edge Function**.
- **WhatsApp** : liens `wa.me` pré-remplis uniquement (aucune API payante).
- **Tests** : Vitest (logique), Playwright (parcours + régression visuelle contre `design/captures/`).
- **Monorepo** npm workspaces :

```
apps/web            PWA (écrans, Dexie, synchro, SW)
apps/public         page publique de paiement client (/p/...), build séparé, ultra-légère
apps/mobile         enveloppe Capacitor
packages/core       types, règles métier pures (calculs, étapes, gabarits), testées à 100 %
packages/payments   PaymentAdapter + implémentations
packages/messages   modèles WhatsApp + rendu des variables
supabase/           migrations SQL, policies RLS, edge functions (webhook paiement, lien de paiement)
design/             prototype + captures (ne pas modifier)
docs/               DECISIONS.md, TODO-PRODUIT.md, BLOCAGES.md, RUNBOOK.md
```

---

## 3. Système de design (extrait du prototype — à centraliser dans `src/ui/tokens.ts`)

Couleurs : fond `#F5F2EC` · surface `#FFFFFF` · bordure `#E6E1D6` (et `#D9D3C7` sur champs) · texte `#1A1A1A` · texte secondaire `#5B5750` · texte atténué `#6B675F` / `#8A857B` · **primaire vert** `#155E4A` (foncé `#0E3F31`, clair `#E3F0EA`) · **accent ocre** `#D9822B` (ombre `rgba(217,130,43,.35)`) · caisse sombre `#1A1A1A` avec jaune `#F3C96B` · WhatsApp `#25D366` sur texte `#073B1E`, fond `#E3F5EB` icône `#0B6B3F` · statut en retard `#B42318` / badge `#FDECEA` + `#9A1F12` · prête `#E3F5EB` + `#0B6B3F` · en cours `#E6EEF8` + `#1B4F8F` · alerte douce `#FFF1E0` + `#8A4B10` / `#FFF7EC` + `#F1DDBE` · Orange Money `#F28C1E` · MTN MoMo `#F5C400` · avatars `#155E4A #1B4F8F #7A4E2D #8A3B6E #B4551F #4A6B2A`.

Typo : Inter 400/500/600/700. Tailles utilisées : 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 26 px. Rayons : 8, 9, 10, 12, 14, 16, 18, 999 (pilules), 50 % (avatars). Cibles tactiles ≥ 44 px (boutons 46–56 px de haut). Barre du bas : 4 onglets Commandes / Clients / Caisse / Atelier, onglet actif en `#155E4A` gras, inactifs `#6B675F`, `padding: 8px 6px 22px`.

Toute valeur présente dans un `.dc.html` et absente de cette liste doit être ajoutée aux tokens, jamais approximée.

---

## 4. Modèle de données (cahier §5, précisé par le prototype)

Toutes les tables portent `id` (uuid v4 généré côté client), `atelier_id`, `created_at`, `updated_at`, `deleted_at` (suppression logique), `version` (entier incrémenté à chaque écriture). Même schéma dans Dexie et Postgres.

- `atelier` : nom, logo_url, ville, devise (`XAF`, affichée « F » / « FCFA »), palier (`gratuit|atelier|pro`), date_expiration, slug_public.
- `utilisateur` : atelier_id, nom, telephone, role (`patron|membre`), initiales, couleur_avatar.
- `client` : nom, telephone (clé WhatsApp, format `6 77 12 34 56`, stocké E.164 `+2376…`), genre (`F|H|E`), notes, nb_commandes (dérivé), reste_du (dérivé).
- `jeu_mesures` : client_id, gabarit (`F|H|E`), titre (ex. « Robe kaba »), champs `[{label, valeur_cm, ordre, perso:boolean}]`, note_vocale_url, note_vocale_duree_s, date. Gabarits par défaut **exactement** ceux du prototype : Femme = Épaule, Poitrine, Dessous poitrine, Taille, Hanches, Long. robe, Long. manche, Tour de bras, Encolure, Long. taille-genou ; Homme = Épaule, Poitrine, Taille, Long. veste, Long. manche, Tour de cou, Long. pantalon, Tour cuisse, Bas pantalon, Entrejambe ; Enfant = Épaule, Poitrine, Taille, Hanches, Long. robe, Long. manche, Encolure, Tour de bras.
- `commande` : numero (`AAAA-NNN`, ex. `2026-048`), client_id, description, photo_modele_url, photo_tissu_url, jeu_mesures_id, date_remise, prix_total, statut_index (0–6), assigne_a (utilisateur_id|null), etapes `[{libelle, ordre, fait_le}]` initialisées depuis le modèle d'étapes de l'atelier.
- `etapes_atelier` (config) : par défaut `Reçue → Coupe → Assemblage → Essayage → Retouches → Prête → Livrée`, modifiable (ajout, renommage, réordonnancement) ; les commandes existantes gardent leur liste figée.
- `paiement` : commande_id, type (`acompte|versement|solde`), montant, moyen (`especes|om|momo|lien`), statut (`recu|en_attente|echoue`), ref_transaction, date, a_distance:boolean.
- `depense` (S) : commande_id, libelle, montant.
- `modele_message` : type (`confirmation|pret|rappel_essayage|relance_solde|etape`), texte avec variables `{nom} {montant} {date} {etape} {atelier} {lien}`. Textes par défaut = ceux du prototype (`Commande.dc.html`, objet `msgs`).
- `abonnement` : palier, montant, periode (`mensuel|annuel`), statut, ref_paiement, debut, fin.
- `lien_paiement` : commande_id, token (opaque, 24+ caractères), montant, statut, expire_le, adapter, ref_externe.

Contraintes : `atelier_id` sur tout + RLS `atelier_id = auth.jwt()->>'atelier_id'` ; la page publique lit via une **vue restreinte** exposée par Edge Function (jamais la table brute). Montants en entiers (FCFA, pas de décimales).

---

## 5. Hors-ligne et synchro (non négociable, à de-risquer en premier)

- Toute écriture passe par `repo.write(table, entity)` : écrit dans Dexie, pousse une ligne dans `outbox` `{table, id, op, payload, version, queued_at}`, met à jour l'UI immédiatement.
- `SyncEngine` tourne : au démarrage, au retour de `navigator.onLine`, toutes les 60 s en ligne, et à la demande (bouton « Synchroniser »). Il (1) pousse l'outbox par lots de 50 en upsert, (2) tire les changements `updated_at > last_pull` par table, (3) applique « dernière écriture gagne **au niveau champ** » (merge champ par champ en comparant `updated_at` des champs — stocke un `field_updated_at` JSON), **sauf** sur `paiement.montant`, `commande.prix_total`, `paiement.statut` : ces champs ne s'écrasent jamais silencieusement ; en cas de conflit on garde les deux valeurs dans `conflits` et on affiche un badge « à vérifier » sur la commande.
- Aucune perte possible : l'outbox n'est purgée qu'après accusé serveur ; les photos/notes vocales sont stockées localement (Dexie blobs, compressés : images ≤ 1280 px / JPEG q 0,75, audio Opus 24 kbps) et envoyées au Storage après la donnée.
- Indicateur d'état **exactement** comme le prototype : pastille jaune + « Hors ligne · N à synchroniser » dans l'en-tête de l'accueil ; « Sauvegardé sur le téléphone · copie cloud à la prochaine connexion » sous les mesures ; « Sauvegarde cloud active · Dernière synchro : … · N éléments en attente » sur l'écran Atelier.
- Test obligatoire : Playwright avec `context.setOffline(true)` → créer client + mesures + commande + acompte → `setOffline(false)` → vérifier en base Supabase (ou mock) : tout présent, aucun doublon, et le même scénario depuis deux navigateurs en conflit sur un montant produit un `conflit` et non un écrasement.

---

## 6. Paiement : adaptateur remplaçable

```ts
export interface PaymentAdapter {
  name: 'mock' | 'monetbil' | 'campay' | 'cinetpay';
  createPaymentLink(input: { atelierId: string; commandeId: string; montant: number; telephone?: string; moyen?: 'om'|'momo' }): Promise<{ url: string; ref: string; expiresAt: string }>;
  initiatePush(input: { ref: string; telephone: string; moyen: 'om'|'momo' }): Promise<{ status: 'pending' }>;   // demande de confirmation sur le téléphone du client
  verifyWebhook(req: Request): Promise<{ ref: string; status: 'recu'|'echoue'; montant: number; raw: unknown } | null>;
  chargeSubscription(input: { atelierId: string; palier: 'atelier'|'pro'; periode: 'mensuel'|'annuel'; telephone: string; moyen: 'om'|'momo' }): Promise<{ ref: string; status: 'pending' }>;
}
```

- Un seul point de choix : `PAYMENT_ADAPTER=mock|monetbil|campay` en variable d'environnement. Le reste du code ne connaît que l'interface.
- Flux P5 (exactement le prototype) : atelier tape « Lien de paiement » → `createPaymentLink` → le lien est inséré dans le message WhatsApp « Prête » (`{lien}`) → le client ouvre `/p/:slug/:numero` (apps/public) : voit modèle, progression, prix total, déjà payé, solde ; choisit Orange Money ou MTN MoMo ; son numéro est pré-rempli ; « Payer N F » → `initiatePush` → écran d'attente → webhook → `paiement{type:'solde', moyen, a_distance:true, statut:'recu'}` créé côté serveur → l'app atelier le reçoit à la prochaine synchro (ou en temps réel via Supabase Realtime si en ligne) → le reste passe à 0 → écran client « Paiement reçu » avec la référence, « Total payé 45 000 F / 45 000 F », « Reste 0 F — soldée », « L'atelier a été notifié automatiquement ».
- `MockAdapter` : confirme automatiquement après 3 s et permet les tests de bout en bout sans compte agrégateur.

---

## 7. Spécification écran par écran (comportements à implémenter au-delà du visuel)

Reproduis le visuel depuis le `.dc.html` ; voici ce qui doit **marcher** derrière.

**Accueil (`Main`)** — « Bonsoir, / Bonjour, » selon l'heure ; nom de l'atelier ; compteurs réels (en cours = statut < Livrée et non en retard ; en retard = date_remise < aujourd'hui et statut < Prête ; prêtes = statut Prête). Filtres persistants pendant la session. Carte = client, description, badge étape (couleur par état), échéance (« Demain · 14 déc. », « En retard de 2 j », « Livraison 16 déc. », « 20 déc. »), reste. Tri : en retard d'abord, puis par date de remise. Bouton + → nouvelle commande. Liste virtualisée au-delà de 50 cartes.

**Clients** — compteur « 48 fiches · toutes hors ligne » réel ; recherche sur nom et numéro (insensible aux accents et aux espaces), résultats < 50 ms sur 1 000 fiches (index Dexie) ; ligne = avatar initiales, nom, téléphone, « Femme · 3 commandes », pilule « N mesures », « doit X F » en rouge si reste > 0 ; bouton « Nouveau client » → formulaire minimal (nom, téléphone, genre, notes) en **un écran**, puis ouverture directe de la fiche mesures.

**Fiche client / mensurations** — en-tête nom, téléphone, genre, « N jeux de mesures », icône WhatsApp → `wa.me/<E.164>` ; segment Femme / Homme / Enfant = gabarit du jeu courant ; grille 2 colonnes, saisie décimale en cm, sauvegarde automatique à la perte de focus (pas de bouton obligatoire — « Enregistrer » reste présent et force la synchro) ; « Champ perso » ajoute une ligne nommée par l'utilisateur ; sélecteur de jeu (« Jeu « Robe kaba » · 2 déc. 2026 ») avec « Nouveau jeu » qui duplique le précédent ; **note vocale** : enregistrement MediaRecorder, durée affichée (« 0:42 »), onde de 8 barres, lecture au tap, transcription facultative **non** requise (la citation du prototype est un libellé saisi manuellement « Légende de la note ») ; « Nouvelle commande » → formulaire pré-rempli avec ce client et ce jeu.

**Nouvelle commande** — carte client avec « Mesures liées : jeu « … » » et « Changer » ; description multi-ligne ; boutons « Photo modèle » / « Photo tissu » (caméra ou galerie, compression) ; date de remise : +3 j / +7 j / +14 j / Choisir… (sélecteur natif), ligne « Remise prévue le 27 déc. 2026 · rappel J-2, J-1, jour J (même hors ligne) » ; Prix total et Acompte reçu en FCFA avec formatage « 45 000 » à la saisie ; bloc vert « Reste à payer N F » + « Acompte N % du total » recalculés à chaque frappe ; « Créer la commande » crée commande + paiement acompte (si > 0) + numéro séquentiel, planifie les 3 notifications locales, ouvre le détail avec le panneau WhatsApp « confirmation » déjà déplié.

**Détail commande** — stepper 7 étapes : étapes faites en vert plein avec ✓, courante contour vert, à venir grises ; un tap sur une étape passée revient en arrière (confirmation simple) ; bouton « Passer à « X » » avance d'une étape, horodate, et déplie le panneau WhatsApp avec le message du type correspondant (étape, prêt, livré) ; « Envoyer via WhatsApp » ouvre `wa.me` avec le texte encodé ; sur « Livrée » le bouton devient « Commande livrée » et se désactive. Bloc Paiement : lignes réelles (« Acompte · 2 déc. · espèces », « Versement · 9 déc. · MTN MoMo », « Solde · … · à distance »), total, reste en ocre, « Encaisser » ouvre une feuille montant + moyen, « Lien de paiement » (§6). Bloc Modèle avec vignette photo. Icône règle → fiche mesures liée.

**Caisse** — bascule Semaine / Mois ; « Encaissé » = somme des paiements reçus sur la période ; « Reste à recouvrer » = somme des restes sur commandes non livrées ou livrées non soldées ; barres = encaissé par jour (semaine) ou par semaine (mois), barre du jour en jaune ; liste « Qui me doit combien » triée par montant décroissant, info colorée (rouge si en retard, vert « livrée, soldée ») ; bouton WhatsApp par ligne → message `relance_solde` avec montant et lien de paiement généré à la volée.

**Équipe** — masqué de la navigation tant que l'atelier a 1 seul utilisateur (accessible via « Équipe » sur l'écran Atelier, qui affiche alors l'invitation) ; invitation par lien/numéro ; Vue patron : carte par membre (rôle, « N tâches en cours », jauge de charge = tâches / 5 plafonnée, couleur ocre > 60 %), liste de ses tâches (point coloré, échéance) ; bouton « Assigner « Commande » à… » ouvre la liste des membres avec « dispo / chargé » ; Vue tailleur : bandeau « Mes tâches · Prénom · Tailleur · pas d'accès à la caisse ni aux stats », cartes avec « Voir mesures » et « Étape terminée ✓ » (avance l'étape de la commande). Permissions : rôle `membre` n'accède ni à Caisse, ni à Atelier/abonnement, ni aux montants (prix, reste masqués).

**Page publique client (`apps/public`)** — pas de compte, pas de cookie ; bandeau « atelier.app/p/… · ouvert depuis WhatsApp » remplacé par l'URL réelle ; contenu §6 ; pied « Lien sécurisé · aucun compte à créer · L'OS de l'atelier ». Poids total < 150 Ko gzip.

**Atelier & abonnement** — profil (nom, ville, devise, « N utilisateur(s) ») ; carte sauvegarde (Synchroniser / Exporter mes données → ZIP JSON + CSV + médias, généré côté client) ; palier actuel ; sur Gratuit : bandeau « 18 / 20 clients utilisés… » avec le **blocage doux** exact : au-delà de 20 clients on peut toujours créer et consulter, mais lien de paiement et rappels sont mis en pause avec message explicite ; cartes de paliers (Gratuit « 20 clients · commandes · caisse · rappels wa.me » / Atelier « Clients illimités · paiement à distance · note vocale · 3 membres », badge Recommandé / Pro « Membres illimités · tableau de bord · vitrine · reçus PDF »), prix via constante `PRIX_PALIERS` (placeholder `[PRIX]`) ; sélection d'un palier payant déplie le panneau sombre « Payer le palier X · [PRIX] / mois · annuel : 2 mois offerts » avec Orange Money / MTN MoMo → `chargeSubscription` → application du palier à la confirmation du webhook, relance 3 jours avant expiration.

**Compte** — écran unique : téléphone + code OTP (Supabase Auth), ou e-mail ; première connexion → création de l'atelier (nom, ville) → accueil en moins de 10 minutes, sans tutoriel bloquant (3 bulles d'aide facultatives maximum).

---

## 8. Qualité, tests, performance

- `packages/core` : 100 % de couverture sur calculs (reste, %, retard, compteurs, périodes de caisse, charge membre), rendu des modèles de message, gabarits, merge de synchro.
- Playwright : les 6 parcours P1–P6 du cahier, **hors ligne**, plus le scénario de la vidéo de démo (créer Abena → mesures → commande 45 000 / acompte 25 000 → étapes → lien → paiement mock → reste 0 → caisse).
- **Régression visuelle** : pour chaque capture de `design/captures/`, un test Playwright charge le même état avec les données de démonstration (`src/demo/seed.ts`, reprenant exactement les données du prototype : Abena Clarisse, Fotso Patrick, Nkolo Sandrine, Tchouta Rose, Essomba Jean, Mbarga Lucie ; membres Bertrand M., Aïcha D., Paul ; commande 2026-048 « Robe kaba, pagne wax bleu, manches ballon », 45 000 F, etc.) et compare à 390×844 avec un seuil de 1,5 % de pixels différents. Tout échec se corrige côté app, jamais en modifiant la capture.
- Budget : JS initial < 250 Ko gzip, démarrage à froid < 3 s sur un profil CPU ×4 ralenti dans Lighthouse, score PWA 100, accessibilité ≥ 95 (vrais `<button>`, `<a>`, `<label>`, `aria-label` sur icônes, contrastes ≥ 4,5:1 comme dans le prototype).
- Lint + typecheck stricts (`tsc --noEmit`, ESLint) dans `npm run check`, exécuté en CI (GitHub Actions : check, tests unitaires, Playwright headless, build web + public).

---

## 9. Séquence de travail (dans cet ordre, un commit par étape minimum)

1. **Squelette** : monorepo, workspaces, Vite + TS + PWA, Inter auto-hébergée, tokens, routeur avec les 9 routes et la barre du bas, Dexie + schéma complet + seed de démo, Supabase migrations + RLS, `SyncEngine` « à blanc » (outbox → table de test) + test offline/online. → `docs/DECISIONS.md` rempli.
2. **Clients + mensurations** (P1) : écrans `Clients` et `Mensurations` au pixel, recherche, gabarits, champs perso, note vocale, régression visuelle verte sur 02, 02b, 03, 03b.
3. **Commandes** (P2, P3) : `NouvelleCommande`, `Commande`, `Main`, stepper, échéances, notifications locales, modèles de messages WhatsApp, régressions 01, 01b, 04, 04b, 05, 05b, 05c.
4. **Caisse** (P4) : écran `Caisse`, calculs, relances, régression 06.
5. **Abonnement + compte** : OTP, création atelier, écran `Abonnement`, paliers, blocage doux, export, `PaymentAdapter` + Mock + `chargeSubscription`, régressions 09, 09b.
6. **Paiement à distance** (P5) : `lien_paiement`, Edge Functions, `apps/public`, webhook, réconciliation, Realtime, régressions 08, 08b, 08c, test de bout en bout avec Mock.
7. **Équipe** (P6) : invitations, rôles, `Equipe`, assignation, vue tailleur, permissions, régressions 07, 07b, 07c.
8. **Capacitor** : `apps/mobile`, notifications locales natives, script APK, icône et splash aux couleurs du prototype.
9. **Finition** : Lighthouse, budgets, `docs/RUNBOOK.md` (déploiement Supabase + hébergement statique Cloudflare Pages/Netlify/Vercel pour `apps/web` et `apps/public`, variables d'env, rotation des clés, sauvegardes), `README.md` (démarrer en 5 commandes, compte démo), `docs/TODO-PRODUIT.md` à jour.

À chaque étape : `npm run check && npm test` verts, commit conventionnel (`feat(clients): …`), et une ligne dans `docs/JOURNAL.md` (date, ce qui est fait, ce qui reste). En fin de séquence, ouvre une PR `build/mvp-v1` vers `main` dont la description liste les régressions visuelles vertes et les écarts résiduels avec le prototype (il ne doit pas y en avoir).

---

## 10. Critères d'acceptation (tu as fini quand tout est vrai)

- Les 20 captures de `design/captures/` passent en régression visuelle.
- Un atelier crée client + mesures + commande + acompte **sans réseau**, et tout se synchronise au retour du réseau, sans perte ni doublon ; un conflit sur un montant produit un marqueur, pas un écrasement.
- Les alertes J-2 / J-1 / jour J se déclenchent hors ligne (test avec horloge simulée).
- Un rappel WhatsApp part en 1 tap avec le bon texte et les bonnes variables.
- Un client paie son solde via le lien (adaptateur Mock) et le reste passe à 0 côté atelier sans saisie.
- Un atelier souscrit un palier en mobile money (Mock) et le palier s'applique ; le blocage doux se comporte comme décrit.
- Changer `PAYMENT_ADAPTER` ne touche qu'un fichier de configuration.
- `README.md` permet à quelqu'un d'autre de lancer le projet, le seed et les tests en moins de 10 minutes.

Commence maintenant par l'étape 1. Ne pose pas de question : lis `docs-cahier-des-charges.md`, ouvre les 9 fichiers de `design/prototype/`, puis code.

---

## 11. Projet Supabase déjà créé — à utiliser tel quel

| Élément | Valeur |
|---|---|
| Nom du projet | `os-atelier` (organisation `takoua`, plan Free) |
| Project ref | `pobmfjsjcpdtarcyfcfz` |
| URL | `https://pobmfjsjcpdtarcyfcfz.supabase.co` |
| Région | `eu-west-1` (West EU, Irlande) |
| Clé publique (publishable) | `sb_publishable_gNRoBd9c05MVIttn2A3Xlw_ou4vLdDc` |
| Data API | activée ; RLS activée automatiquement sur les nouvelles tables |
| Clé secrète, mot de passe DB, access token | **fournis par l'humain** dans `.env` (jamais dans le dépôt) — voir `.env.example` |

Règles :

- Copie `.env.example` en `.env` ; si `SUPABASE_SECRET_KEY`, `SUPABASE_DB_PASSWORD` ou `SUPABASE_ACCESS_TOKEN` sont vides, **continue quand même** : développe et teste contre une instance locale (`supabase start`) et note dans `docs/BLOCAGES.md` que le déploiement distant attend ces secrets. Ne tente jamais de les deviner ni de les lire ailleurs.
- Utilise les **nouvelles clés** (`sb_publishable_…` / `sb_secret_…`), pas les clés legacy `anon` / `service_role` (retirées début 2027). Le client Supabase JS accepte la clé publishable à la place de l'anon key.
- CLI : `supabase init` (si absent) → `supabase link --project-ref pobmfjsjcpdtarcyfcfz` → migrations dans `supabase/migrations/` → `supabase db push`. Edge Functions : `supabase functions deploy <nom>`. Mets ces commandes dans `docs/RUNBOOK.md` et dans un script `npm run db:push`.
- Auth : active **e-mail OTP** par défaut (fonctionne sans configuration). L'**OTP par SMS** requiert un fournisseur (Twilio/MessageBird/Vonage) : prépare le code et la doc, laisse la configuration du fournisseur en TODO produit.
- Dans Authentication → URL configuration, le Site URL et les Redirect URLs de production seront ajoutés au déploiement (RUNBOOK) : prévois `http://localhost:5173` en dev.
- Storage : crée via migration les buckets privés `photos` et `notes-vocales` (politiques par `atelier_id`), et le bucket public `logos`.
- Ne modifie jamais les paramètres de facturation, de membres ou de suppression du projet.
