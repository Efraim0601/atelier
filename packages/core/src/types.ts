// Modèle de données — identique dans Dexie (apps/web) et Postgres (supabase/migrations).
// Toutes les entités synchronisées portent les colonnes communes de `Base`.

export type UUID = string;
export type ISODate = string; // 'YYYY-MM-DD'
export type ISODateTime = string; // ISO 8601 complet

export interface Base {
  id: UUID;
  atelier_id: UUID;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  deleted_at: ISODateTime | null;
  version: number;
  /** Horodatage par champ, pour la fusion « dernière écriture gagne au niveau champ ». */
  field_updated_at?: Record<string, ISODateTime>;
  /** Conflits sur champs protégés (montants) : jamais d'écrasement silencieux. */
  conflits?: Conflit[];
}

export type Palier = 'gratuit' | 'atelier' | 'pro';
export type Genre = 'F' | 'H' | 'E';
export type Role = 'patron' | 'membre';

export interface Atelier extends Base {
  nom: string;
  logo_url: string | null;
  ville: string;
  quartier: string | null;
  telephone: string | null; // E.164
  devise: 'XAF';
  palier: Palier;
  date_expiration: ISODate | null;
  slug_public: string;
}

export interface Utilisateur extends Base {
  nom: string;
  telephone: string | null;
  role: Role;
  /** Libellé affiché : « Tailleur », « Tailleuse », « Apprenti »… */
  fonction: string | null;
  initiales: string;
  couleur_avatar: string;
  auth_user_id: string | null;
}

export interface Client extends Base {
  nom: string;
  /** « Mme », « M. », « Mlle » — utilisé dans les messages (« Mme Abena »). */
  civilite: string | null;
  telephone: string | null; // E.164 (+2376…)
  genre: Genre;
  notes: string | null;
  couleur_avatar: string;
  /** Fiche rattachée (enfant / tiers) : « via Tchouta Rose ». */
  parent_id: UUID | null;
}

export interface ChampMesure {
  label: string;
  valeur_cm: number | null;
  ordre: number;
  perso: boolean;
}

export interface JeuMesures extends Base {
  client_id: UUID;
  gabarit: Genre;
  titre: string;
  champs: ChampMesure[];
  note_vocale_url: string | null;
  note_vocale_duree_s: number | null;
  note_vocale_legende: string | null;
  date: ISODate;
}

export interface EtapeCommande {
  libelle: string;
  ordre: number;
  fait_le: ISODateTime | null;
}

export interface Conflit {
  champ: string;
  local: unknown;
  distant: unknown;
  detecte_le: ISODateTime;
}

export interface Commande extends Base {
  numero: string; // AAAA-NNN
  client_id: UUID;
  titre: string; // libellé court : « Robe kaba »
  description: string;
  photo_modele_url: string | null;
  photo_tissu_url: string | null;
  jeu_mesures_id: UUID | null;
  date_remise: ISODate;
  prix_total: number;
  statut_index: number;
  assigne_a: UUID | null;
  etapes: EtapeCommande[];
  livree_le: ISODateTime | null;
}

export interface EtapesAtelier extends Base {
  etapes: string[];
}

export type TypePaiement = 'acompte' | 'versement' | 'solde';
export type MoyenPaiement = 'especes' | 'om' | 'momo' | 'lien';
export type StatutPaiement = 'recu' | 'en_attente' | 'echoue';

export interface Paiement extends Base {
  commande_id: UUID;
  type: TypePaiement;
  montant: number;
  moyen: MoyenPaiement;
  statut: StatutPaiement;
  ref_transaction: string | null;
  date: ISODate;
  a_distance: boolean;
}

export interface Depense extends Base {
  commande_id: UUID;
  libelle: string;
  montant: number;
}

export type TypeMessage = 'confirmation' | 'pret' | 'rappel_essayage' | 'relance_solde' | 'etape' | 'livre';

export interface ModeleMessage extends Base {
  type: TypeMessage;
  texte: string;
}

export interface Abonnement extends Base {
  palier: Palier;
  montant: number;
  periode: 'mensuel' | 'annuel';
  statut: 'en_attente' | 'actif' | 'echoue' | 'expire';
  ref_paiement: string | null;
  debut: ISODate | null;
  fin: ISODate | null;
}

export interface LienPaiement extends Base {
  commande_id: UUID;
  token: string;
  montant: number;
  statut: 'actif' | 'paye' | 'expire';
  expire_le: ISODateTime;
  adapter: string;
  ref_externe: string | null;
  url: string;
  moyen_choisi?: 'om' | 'momo' | null;
  telephone_payeur?: string | null;
}

export interface TablesMap {
  atelier: Atelier;
  utilisateur: Utilisateur;
  client: Client;
  jeu_mesures: JeuMesures;
  commande: Commande;
  etapes_atelier: EtapesAtelier;
  paiement: Paiement;
  depense: Depense;
  modele_message: ModeleMessage;
  abonnement: Abonnement;
  lien_paiement: LienPaiement;
}

export type TableName = keyof TablesMap;

export const SYNC_TABLES: TableName[] = [
  'atelier',
  'utilisateur',
  'client',
  'jeu_mesures',
  'commande',
  'etapes_atelier',
  'paiement',
  'depense',
  'modele_message',
  'abonnement',
  'lien_paiement',
];
