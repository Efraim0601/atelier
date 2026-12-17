# À trancher / à fournir côté produit

- **Prix des paliers** Atelier et Pro : constante `PRIX_PALIERS` (`packages/core/src/metier.ts`) affiche `[PRIX]`.
  Tant que le montant est `null`, aucun débit réel n'est lancé (message explicite) ; en mode mock, la souscription
  est simulée à 0 F pour dérouler le parcours.
- **Agrégateur** : compte marchand Monetbil (ou CamPay) à ouvrir ; confirmer le format exact de la signature de
  notification et les codes opérateurs (`CM_ORANGEMONEY`, `CM_MTNMOBILEMONEY`).
- **OTP par SMS** : choisir et configurer un fournisseur dans Supabase (Twilio / MessageBird / Vonage).
  L'OTP par e-mail fonctionne sans configuration (retenu pour le MVP).
- **Textes de messages non présents dans le prototype** (proposés dans `packages/messages`) : confirmation de
  commande, relance de solde. La table `modele_message` permet de les personnaliser par atelier ; l'écran
  d'édition (comme celui des étapes) n'est pas prototypé et reste à dessiner.
- **Libellé de la pastille en ligne** (« En ligne · synchronisé ») : non prototypé.
- **Nom de domaine** de la page publique (le prototype montre `atelier.app/p/...`).
- **Écrans non prototypés** (compte, nouveau client, feuille « Encaisser », ajout de membre, bandeau de conflit) :
  construits avec les seuls composants et styles du prototype ; à valider visuellement.
- **Écran « Paiement reçu »** de la page publique : le bouton de démo « Voir côté atelier » est remplacé par
  « Écrire à l'atelier sur WhatsApp » (voir DECISIONS) — à confirmer.
- **Bulles d'aide** (3 maximum, facultatives) : contenu à rédiger.
- **Pastille « V1.1 · visible dès 2 membres »** (écran Équipe) : note de cadrage du prototype conservée telle quelle ;
  à retirer si elle n'était destinée qu'aux maquettes.
