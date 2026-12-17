# À trancher / à fournir côté produit

- **Prix des paliers** Atelier et Pro : constante `PRIX_PALIERS` (`packages/core/src/metier.ts`) affiche `[PRIX]`.
  Tant que le montant est `null`, la souscription est refusée avec un message explicite.
- **Agrégateur** : compte marchand Monetbil (ou CamPay) à ouvrir ; confirmer le format exact de la signature de
  notification et les codes opérateurs (`CM_ORANGEMONEY`, `CM_MTNMOBILEMONEY`).
- **OTP par SMS** : choisir et configurer un fournisseur dans Supabase (Twilio / MessageBird / Vonage).
  L'e-mail OTP fonctionne sans configuration.
- **Textes de messages non présents dans le prototype** (proposés, modifiables dans l'app) :
  confirmation de commande, relance de solde.
- **Libellé de la pastille en ligne** (« En ligne · synchronisé ») : non prototypé.
- **Nom de domaine** de la page publique (le prototype montre `atelier.app/p/...`).
- **Écrans non prototypés** (connexion, nouveau client, feuille « Encaisser », édition des étapes/messages) :
  construits avec les seuls composants et styles du prototype ; à valider visuellement.
