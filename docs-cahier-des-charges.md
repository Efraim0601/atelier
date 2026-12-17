# Cahier des charges — SaaS de gestion pour ateliers de couture
## « L'OS de l'atelier » — Afrique centrale (Cameroun d'abord)

> Version 1 — base de conception. Scopé pour **un fondateur solo construisant avec des outils IA**, budget = hébergement.
> Décisions de cadrage déjà prises : **segment** = atelier-équipe (3–15) *qui se réduit élégamment au solo* · **angle** = OS de l'atelier + paiement client à distance · **géo** = Cameroun d'abord (Yaoundé/Douala) · **ressources** = solo + IA + hébergement.

---

## 1. Objectifs & principes directeurs

**Objectif produit.** Permettre à un atelier de gérer, depuis un téléphone Android d'entrée de gamme et même sans connexion, l'intégralité de son cycle : client → mensurations → commande → production (équipe) → acomptes/soldes → livraison, avec des rappels et un paiement du solde à distance.

**Les 6 principes non négociables** (ils tranchent tous les arbitrages) :

1. **Offline-first réel.** L'app doit être 100 % utilisable sans réseau ; la synchro se fait en arrière-plan au retour de la connexion. Ce n'est pas une option, c'est le socle.
2. **Léger & économe en data.** Fonctionne sur Android bas de gamme, faible RAM, forfait data cher. Images compressées, pas de gros téléchargements.
3. **Onboarding < 10 minutes, sans formation.** Un tailleur crée sa 1ʳᵉ commande seul le jour de l'installation. Si ça demande une formation, c'est raté.
4. **Solo → équipe sur le même produit.** Un solo ne voit jamais la complexité « équipe ». Les fonctions multi-utilisateurs sont masquées tant qu'il n'y a qu'un utilisateur.
5. **Confiance & données.** Sauvegarde cloud visible et rassurante, jamais de perte de mensurations. C'est l'argument anti-« je préfère mon carnet ».
6. **Modules externes remplaçables.** Paiement et notifications sont des briques isolées (adaptateurs), jamais codées en dur — parce que les agrégateurs et les règles opérateurs changent.

**Hors périmètre au démarrage** (pour tenir le scope solo) : app iOS native, marketplace multi-ateliers, financement/BNPL, comptabilité complète, gestion de stock tissus avancée, multi-langues locales complètes. Tout ça est explicitement repoussé en V2/V3.

---

## 2. Personas & parcours clés

**Persona principal — Patron(ne) d'atelier (3–15 pers.).** Gère commandes + équipe + trésorerie. A besoin de voir « qui fait quoi » et « qui me doit combien ».
**Persona secondaire — Tailleur solo.** Même produit, vue simplifiée, pas de gestion d'équipe visible.
**Utilisateur interne — Tailleur/apprenti.** Reçoit des tâches, met à jour l'avancement d'une commande.
**Bénéficiaire externe — Client final.** Ne s'inscrit pas ; reçoit un lien WhatsApp pour suivre sa commande et payer son solde.

**Parcours critiques à rendre irréprochables (happy paths) :**
- P1 — Créer un client + sa fiche de mensurations en < 2 min.
- P2 — Créer une commande (modèle, photo, échéance, prix, acompte) en < 2 min.
- P3 — Faire avancer une commande d'une étape et prévenir le client (1 tap → WhatsApp pré-rempli).
- P4 — Encaisser un acompte / enregistrer un solde et voir le reste dû.
- P5 — (Différenciateur) Envoyer au client un lien pour payer son solde à distance en mobile money.
- P6 — (Équipe) Assigner une commande/tâche à un tailleur et suivre son avancement.

---

## 3. Exigences fonctionnelles (priorisation MoSCoW)

> **M** = Must (MVP) · **S** = Should (peu après MVP) · **C** = Could (V2) · **W** = Won't (plus tard).

### Module A — Compte, atelier & équipe
- **[M]** Création de compte atelier (téléphone + code OTP, ou email). 1 seul écran.
- **[M]** Profil atelier (nom, logo, ville, devise = FCFA).
- **[M]** Mode solo par défaut ; **[S]** inviter des membres (tailleur, apprenti) par lien/numéro.
- **[S]** Rôles & permissions simples : Patron (tout), Membre (commandes/tâches assignées, pas la caisse ni les stats).
- **[C]** Journal d'activité (qui a modifié quoi).

### Module B — Clients & mensurations *(cœur de la valeur + du lock-in)*
- **[M]** Fiche client : nom, téléphone (clé WhatsApp), genre, notes.
- **[M]** **Mensurations structurées** avec gabarits pré-remplis Homme / Femme / Enfant (épaule, poitrine, taille, hanches, longueur, manche, etc.), **champs personnalisables** par l'atelier.
- **[M]** Plusieurs jeux de mesures par client (ex. évolution, ou mesures d'un tiers).
- **[S]** **Note vocale** attachée à une mesure/commande (détail technique dicté — gros gain terrain).
- **[S]** Photo du modèle / du tissu attachée.
- **[M]** Recherche client instantanée (offline).

### Module C — Commandes & production
- **[M]** Créer une commande : client, description/modèle, photo, mesures liées, **date de remise**, prix total, acompte.
- **[M]** **Workflow d'étapes** visuel (stepper) : Reçue → Coupe → Assemblage → Essayage → Retouches → Prête → Livrée. Étapes **configurables** par l'atelier.
- **[M]** Vue liste filtrable : en cours, en retard, prêtes, livrées.
- **[M]** Alertes d'échéance (J-2 / J-1 / jour J), y compris offline (notifications locales).
- **[S]** Retouches comme sous-étape facturable.
- **[C]** Duplication de commande / modèles récurrents.

### Module D — Argent de l'atelier (caisse)
- **[M]** Acompte + solde par commande, **reste à payer** calculé, en FCFA.
- **[M]** Historique des paiements par commande et par client.
- **[M]** Vue « restes à recouvrer » (qui me doit combien).
- **[S]** Enregistrement de dépenses simples (tissu, fil) pour une marge indicative par commande.
- **[C]** Reçu PDF partageable.

### Module E — Communication client (WhatsApp) *(sans coût API au MVP)*
- **[M]** Boutons d'action → **lien WhatsApp pré-rempli (wa.me)** envoyé depuis le numéro de l'atelier : confirmation de commande, commande prête, rappel d'essayage, relance de solde.
- **[M]** Messages personnalisables (modèles éditables avec variables : nom, montant, date).
- **[C]** Automatisation réelle via API WhatsApp Cloud (templates approuvés) — **uniquement en V2**, quand le volume/revenu le justifie.
- **[C]** Fallback SMS via passerelle locale.

### Module F — Paiement client à distance *(LE différenciateur)*
- **[S]** Générer un **lien de paiement** du solde (via agrégateur mobile money) que le client règle depuis son téléphone (Orange Money / MTN MoMo).
- **[S]** Réconciliation automatique : paiement reçu → solde de la commande mis à jour → notification.
- **[C]** Mini-espace client web (via lien, sans compte) : suivi d'avancement + bouton payer.
- **[C]** Reçu automatique au client.

### Module G — Équipe & tâches *(différenciateur Persona B)*
- **[S]** Assigner une commande (ou une étape) à un membre.
- **[S]** Vue « mes tâches » côté tailleur/apprenti.
- **[C]** Charge de travail par membre, productivité, commissions.
- **[W]** Paie complète (repoussé).

### Module H — Tableau de bord
- **[S]** Chiffres clés : commandes en cours / en retard / prêtes, encaissé du mois, reste à recouvrer.
- **[C]** Stats de rentabilité par commande / période.

### Module I — Abonnement SaaS (monétisation)
- **[M]** Paliers : Gratuit (limité) / Atelier / Pro.
- **[M]** **Encaissement de l'abonnement en mobile money FCFA** via agrégateur (voir §7).
- **[M]** Blocage doux des fonctions premium au-delà du palier + relance.
- **[S]** Remise annuelle (2 mois offerts).

### Module J — Vitrine / boutique *(V2)*
- **[C]** Page publique atelier (catalogue de modèles, contact WhatsApp).
- **[W]** Boutique transactionnelle complète.

---

## 4. Exigences non-fonctionnelles

- **Offline-first :** toutes les opérations CRUD fonctionnent hors-ligne ; file d'attente de synchro + résolution de conflits « dernière écriture gagne » au niveau champ, avec garde-fous sur les montants.
- **Performance :** démarrage à froid < 3 s ; navigation fluide sur Android 8+ / 2 Go RAM.
- **Data :** < quelques Mo par session courante ; images compressées côté client ; synchro différentielle.
- **Sécurité & données :** authentification par OTP téléphone ; chiffrement en transit (HTTPS) et au repos côté serveur ; isolation stricte des données par atelier ; sauvegarde cloud automatique ; export des données de l'atelier sur demande (confiance + conformité).
- **Fiabilité :** aucune perte de mensurations, jamais. Sauvegarde locale + cloud redondante.
- **Langue :** français d'abord ; **[C]** amorces pidgin/anglais dans l'UX (Cameroun bilingue).
- **Accessibilité terrain :** gros boutons, icônes claires, saisie minimale, tolérance à la faible littératie numérique.
- **Installabilité / distribution :** APK partageable (installation via WhatsApp/Bluetooth est courante au Cameroun) et/ou Play Store ; envisager une version web installable (PWA) pour l'essai sans téléchargement.

---

## 5. Modèle de données (esquisse)

Entités principales et relations :

- **Atelier** (id, nom, logo, ville, devise, palier_abonnement, date_expiration)
- **Utilisateur** (id, atelier_id, nom, téléphone, rôle) — *n par atelier*
- **Client** (id, atelier_id, nom, téléphone, genre, notes)
- **JeuDeMesures** (id, client_id, gabarit, {champ:valeur}, note_vocale_url, date)
- **Commande** (id, atelier_id, client_id, description, photo_url, mesures_id, date_remise, prix_total, statut, assigné_à)
- **ÉtapeCommande** (id, commande_id, libellé, ordre, statut, date)
- **Paiement** (id, commande_id, type[acompte|solde], montant, moyen, statut, ref_transaction)
- **Dépense** (id, commande_id, libellé, montant) *(S)*
- **ModèleMessage** (id, atelier_id, type, texte_avec_variables)
- **Abonnement** (id, atelier_id, palier, montant, période, statut, ref_paiement)

Points d'attention : `Paiement.ref_transaction` relie l'agrégateur ↔ la commande (réconciliation) ; tout porte `atelier_id` pour l'isolation (row-level security).

---

## 6. Architecture recommandée (pour un solo + IA)

**Forme générale :** application mobile **local-first** (base de données locale sur le téléphone = source de vérité immédiate) synchronisée avec un **back-end managé** (pas de serveur à administrer soi-même). Le paiement et WhatsApp sont des **adaptateurs** isolés.

```
[ App mobile (offline, DB locale) ]
        │  synchro différée
        ▼
[ Back-end managé : Auth + DB + Storage + règles d'accès ]
        │
        ├── Adaptateur Paiement (agrégateur mobile money)  ← remplaçable
        └── Adaptateur Notifications (wa.me au MVP ; API WhatsApp en V2)
```

**Ce que ça évite à un solo :** administrer des serveurs, écrire l'auth de zéro, gérer la scalabilité, coder des intégrations opérateurs à la main.

---

## 7. Stack technique — options & recommandation

> Aucune stack n'est « la seule bonne ». Le critère décisif, pour toi, est : **celle que tes outils IA génèrent le mieux et le plus proprement**, car tu vas beaucoup t'appuyer dessus.

### 7.1 Application (client)
| Option | Pour | Contre |
|---|---|---|
| **Flutter** (recommandé) | Un seul code → Android (puis iOS/web), excellent offline (DB locale type SQLite/Drift/Isar), APK natif installable (bon pour la distribution/confiance), perf sur Android bas de gamme | Dart moins « mainstream » que JS pour certaines IA |
| **React Native / Expo** | Écosystème JS très bien supporté par les IA, cross-platform, offline via SQLite/WatermelonDB | Un peu plus lourd, offline à câbler soigneusement |
| **PWA (web installable)** | Le plus simple à déployer, essai sans téléchargement, très IA-friendly | Offline moins robuste sur WebView bas de gamme ; « installer un site » inspire moins confiance qu'un APK |

**Reco par défaut : Flutter** (offline + APK + perf), **sauf si tes IA sont nettement plus fortes en JS/React** → alors Expo. Une PWA peut servir de complément « essai rapide ».

### 7.2 Back-end / base de données
| Option | Pour | Contre |
|---|---|---|
| **Supabase** (Postgres) — recommandé | Données relationnelles (clients/commandes/paiements/équipe) bien modélisées, reporting facile, auth + storage + sécurité par ligne inclus, coût faible et prévisible, très IA-friendly | La couche de synchro offline est en partie à ta charge |
| **Firebase (Firestore)** | **Synchro offline quasi intégrée** (gros gain de temps solo), temps réel | NoSQL moins adapté au relationnel/reporting, coûts moins prévisibles à l'échelle, lock-in |

**Reco : Supabase** pour l'adéquation relationnelle + le coût, avec une stratégie de synchro simple (cache local + push/pull). **Si réduire au maximum le code de synchro est ta priorité absolue**, Firestore est défendable. → **Décision à trancher (voir §11).**

### 7.3 Paiement (encaissement abonnement + paiement client)
- **Cameroun / MVP :** un agrégateur local simple et francophone — **Monetbil** ou **CamPay** (MTN MoMo + Orange Money, API légère). 
- **Multi-pays / plus tard :** **CinetPay** ou **PayDunya** (couverture panafricaine, frais ~2–3,5 %).
- **Impératif de conception :** un **adaptateur paiement** unique côté code → changer d'agrégateur = changer une implémentation, pas tout le produit (les opérateurs ont récemment rebattu les cartes des agrégateurs autorisés).

### 7.4 Notifications
- **MVP :** liens **wa.me** pré-remplis (gratuit, envoyé depuis le numéro de l'atelier) + notifications locales pour les échéances.
- **V2 :** API WhatsApp Business Cloud (facturée au message, templates à faire approuver) via un prestataire (BSP), quand le volume le justifie.

### 7.5 Autres
- **Génération PDF** (reçus/factures) : côté client, pour éviter tout coût serveur.
- **Hébergement front (si PWA) :** Vercel / Netlify / Cloudflare Pages (offres gratuites).
- **Stockage images/notes vocales :** storage du back-end managé, avec compression avant upload.

---

## 8. Découpage en versions & séquence de build (solo + IA)

**MVP (viser 6–10 semaines de build à temps plein, à ajuster) — objectif : utilisable en pilote**
Modules A(solo), B, C, D, E, I. → Un atelier gère clients, mesures, commandes, caisse, rappels WhatsApp, et peut s'abonner.

**V1.1 — juste après le pilote**
Module A (équipe + rôles), G (assignation de tâches), F (paiement du solde à distance = le différenciateur), note vocale, tableau de bord (H).

**V2**
Espace client web, automatisation WhatsApp (API), vitrine/boutique (J), stats de rentabilité, remise annuelle.

**V3+**
Marketplace, financement/tontines, comptabilité, multi-langues, expansion CEMAC.

**Ordre de construction conseillé (pour ne jamais être bloqué) :**
1. Auth + modèle de données + synchro offline « à blanc » (le squelette qui de-risque tout le reste).
2. Clients + mensurations (la valeur et le lock-in).
3. Commandes + workflow + échéances.
4. Caisse (acomptes/soldes).
5. WhatsApp wa.me.
6. Abonnement + paiement (agrégateur).
7. → Pilote. Puis équipe + paiement client à distance.

---

## 9. KPIs & critères d'acceptation

**Critères d'acceptation MVP (le produit est « prêt pour pilote » si) :**
- Un atelier crée client + mesures + commande **hors-ligne**, et tout se synchronise correctement au retour du réseau, sans perte ni doublon.
- Les alertes d'échéance se déclenchent même hors-ligne.
- Un rappel WhatsApp part en 1 tap avec le bon message pré-rempli.
- Un atelier peut souscrire et payer un abonnement en mobile money, et le palier s'applique.

**KPIs à suivre dès le pilote (ce sont eux qui valident le business, pas les compliments) :**
- **Rétention à J30** des ateliers pilotes (le signal n°1).
- Nb de commandes créées / atelier / semaine (usage réel).
- Taux de conversion gratuit → payant.
- **Churn mensuel** (< 5 % visé, cf. business plan).
- CAC par canal.

---

## 10. Risques techniques & mitigations

| Risque | Mitigation |
|---|---|
| Synchro offline mal maîtrisée (conflits, doublons, pertes) | De-risquer en tout premier ; règles de conflit claires ; tests réseau instable ; garde-fous sur les montants |
| Changement de règles agrégateurs / opérateurs | Adaptateur paiement remplaçable ; ne pas dépendre d'un seul fournisseur |
| Coûts/complexité WhatsApp API | wa.me au MVP ; API seulement quand rentable |
| Perte de données = perte de confiance | Sauvegarde locale + cloud, export à la demande, restauration testée |
| Sur-scope solo (tunnel de dev sans fin) | Respecter strictement le MVP §8 ; tout le reste attend le pilote |
| Perf sur Android bas de gamme | Tester tôt sur un vrai téléphone d'entrée de gamme, pas seulement un émulateur |

---

## 11. Décisions techniques à trancher (avant de coder)

1. **Framework app : Flutter (défaut) vs Expo/React Native vs PWA** → dépend surtout de ce que tes IA codent le mieux.
2. **Back-end : Supabase (défaut, relationnel/coût) vs Firebase (synchro offline plus simple)**.
3. **Agrégateur de paiement de départ : Monetbil vs CamPay** (les deux OK ; choisir selon docs/frais/support).
4. **Distribution du MVP pilote : APK partagé à la main vs Play Store vs PWA** (l'APK partagé est le plus rapide pour un pilote).
5. **Nom / marque** du produit (utile avant la vitrine et les premiers pilotes).

---

## Annexe — Sources techniques (contexte 2026)

- Agrégateurs paiement Cameroun/CEMAC : Monetbil, CamPay, MyCoolPay, Tranzak, Paynote, CinetPay, PayDunya, Flutterwave (frais ~2–3,5 %) ; note réglementaire sur la réorientation récente des flux par MTN/Orange.
- Tarification WhatsApp Business API : bascule à la facturation **par message** depuis le 01/07/2025 (catégories marketing/utility/authentication/service ; fenêtres de service gratuites) → justifie l'approche wa.me au MVP.
