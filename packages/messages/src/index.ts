import type { TypeMessage } from '@atelier/core';

/**
 * Textes par défaut. Ceux marqués « prototype » sont repris mot pour mot de
 * design/prototype/Commande.dc.html (objet `msgs`) ; les autres sont des
 * propositions à valider (docs/TODO-PRODUIT.md).
 * Variables : {nom} {montant} {date} {etape} {atelier} {lien} {modele}.
 */
export const MODELES_DEFAUT: Record<TypeMessage, string> = {
  // prototype (msgs[3])
  rappel_essayage: 'Bonjour {nom}, votre {modele} est prête pour l’essayage. Passez à l’atelier quand vous voulez. — {atelier}',
  // prototype (msgs[5])
  pret: 'Bonjour {nom}, bonne nouvelle : votre {modele} est prête ! Reste à payer : {montant}. Vous pouvez régler ici : {lien}. — {atelier}',
  // prototype (msgs[6])
  livre: 'Merci {nom} pour votre confiance ! N’hésitez pas à nous envoyer une photo. — {atelier}',
  // prototype (message par défaut)
  etape: 'Bonjour {nom}, votre commande avance : étape « {etape} ». Remise prévue le {date} — {atelier}',
  // à valider (non présent dans le prototype)
  confirmation: 'Bonjour {nom}, votre commande ({modele}) est bien enregistrée. Remise prévue le {date}. Reste à payer : {montant}. — {atelier}',
  // à valider (Caisse : « message WhatsApp pré-rempli avec le montant et le lien de paiement »)
  relance_solde: 'Bonjour {nom}, petit rappel : il reste {montant} à régler pour votre {modele}. Vous pouvez payer ici : {lien}. — {atelier}',
};

export interface VarsMessage {
  nom?: string;
  montant?: string;
  date?: string;
  etape?: string;
  atelier?: string;
  lien?: string;
  modele?: string;
}

/** Remplace les variables ; une variable absente reste visible entre crochets (« [lien] »). */
export function rendreMessage(texte: string, vars: VarsMessage): string {
  return texte.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = (vars as Record<string, string | undefined>)[k];
    return v !== undefined && v !== '' ? v : `[${k}]`;
  }).replace(/([a-zéû])\.\.(?!\.)/g, '$1.'); // « 5 janv.. » → « 5 janv. »
}

/** Texte réellement envoyé : sans lien de paiement, la phrase qui contient « [lien] » est retirée. */
export function texteAEnvoyer(message: string): string {
  return message.replace(/[^.!?\n]*\[lien\][.!?]?/g, '').replace(/ {2,}/g, ' ').trim();
}

/** Type de message à proposer après passage à une étape. */
export function typePourEtape(libelle: string, estDerniere: boolean): TypeMessage {
  if (estDerniere) return 'livre';
  if (libelle === 'Prête') return 'pret';
  if (libelle === 'Essayage') return 'rappel_essayage';
  return 'etape';
}

export const VARIABLES = ['nom', 'montant', 'date', 'etape', 'atelier', 'lien', 'modele'] as const;
