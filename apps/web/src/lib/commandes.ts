import {
  ETAPES_DEFAUT,
  fmtF,
  fmtJourMois,
  initEtapes,
  nomCourt,
  prochainNumero,
  reste,
  titreDepuisDescription,
  type Atelier,
  type Client,
  type Commande,
  type MoyenPaiement,
  type Paiement,
  type TypeMessage,
} from '@atelier/core';
import { MODELES_DEFAUT, rendreMessage } from '@atelier/messages';
import { db } from '../db/db';
import { lienPublic } from './lien';
import { horloge, nouvelle, nowISO, write } from '../db/repo';
import { toISODate } from '@atelier/core';

export const MOYEN_LIBELLE: Record<MoyenPaiement, string> = { especes: 'espèces', om: 'Orange Money', momo: 'MTN MoMo', lien: 'lien de paiement' };
const TYPE_LIBELLE = { acompte: 'Acompte', versement: 'Versement', solde: 'Solde' } as const;

/** « Acompte · 2 déc. · espèces » ; paiement à distance : « Solde · 13 déc. · à distance ». */
export function libellePaiement(p: Pick<Paiement, 'type' | 'date' | 'moyen' | 'a_distance'>): string {
  return `${TYPE_LIBELLE[p.type]} · ${fmtJourMois(p.date)} · ${p.a_distance ? 'à distance' : MOYEN_LIBELLE[p.moyen]}`;
}

/** Type d'un nouvel encaissement : acompte si c'est le premier, solde s'il apure le reste, sinon versement. */
export function typeEncaissement(dejaPaye: number, prix: number, montant: number): Paiement['type'] {
  if (dejaPaye === 0 && montant < prix) return 'acompte';
  return dejaPaye + montant >= prix ? 'solde' : 'versement';
}

export async function modeleTexte(type: TypeMessage): Promise<string> {
  const m = (await db.modele_message.where('type').equals(type).toArray()).find((x) => !x.deleted_at);
  return m?.texte ?? MODELES_DEFAUT[type];
}

/** Variables d'un message pour une commande. `lien` absent → « [lien] » reste visible. */
export function varsCommande(c: Commande, client: Client | undefined, atelier: Atelier | undefined, paiements: Paiement[], lien?: string | null) {
  return {
    nom: client ? nomCourt(client.nom, client.civilite) : '',
    modele: c.titre.charAt(0).toLowerCase() + c.titre.slice(1),
    atelier: atelier?.nom ?? '',
    montant: fmtF(reste(c.prix_total, paiements)),
    date: fmtJourMois(c.date_remise),
    etape: c.etapes[c.statut_index]?.libelle ?? '',
    lien: lien ? lienPublic(lien) : undefined,
  };
}

export async function messageCommande(type: TypeMessage, c: Commande, client: Client | undefined, atelier: Atelier | undefined, paiements: Paiement[], lien?: string | null) {
  return rendreMessage(await modeleTexte(type), varsCommande(c, client, atelier, paiements, lien));
}

export interface NouvelleCommandeInput {
  atelierId: string;
  clientId: string;
  jeuId: string | null;
  description: string;
  dateRemise: string;
  prix: number;
  acompte: number;
  moyenAcompte?: MoyenPaiement;
  photoModele?: string | null;
  photoTissu?: string | null;
}

/** Crée la commande (numéro séquentiel, étapes de l'atelier figées) et l'acompte éventuel. */
export async function creerCommande(i: NouvelleCommandeInput): Promise<Commande> {
  const numeros = (await db.commande.toArray()).map((c) => c.numero);
  const annee = horloge.now().getFullYear();
  const modele = (await db.etapes_atelier.toArray()).find((e) => !e.deleted_at)?.etapes ?? ETAPES_DEFAUT;
  const c: Commande = nouvelle(i.atelierId, {
    numero: prochainNumero(numeros, annee),
    client_id: i.clientId,
    titre: titreDepuisDescription(i.description),
    description: i.description.trim(),
    photo_modele_url: i.photoModele ?? null,
    photo_tissu_url: i.photoTissu ?? null,
    jeu_mesures_id: i.jeuId,
    date_remise: i.dateRemise,
    prix_total: i.prix,
    statut_index: 0,
    assigne_a: null,
    etapes: initEtapes(modele, nowISO()),
    livree_le: null,
  });
  await write('commande', c);
  if (i.acompte > 0) {
    const p: Paiement = nouvelle(i.atelierId, {
      commande_id: c.id,
      type: 'acompte' as const,
      montant: i.acompte,
      moyen: i.moyenAcompte ?? 'especes',
      statut: 'recu' as const,
      ref_transaction: null,
      date: toISODate(horloge.now()),
      a_distance: false,
    });
    await write('paiement', p);
  }
  return c;
}
