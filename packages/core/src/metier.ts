import type { ChampMesure, Commande, EtapeCommande, Genre, ISODate, Paiement } from './types';
import { diffDays, fmtJourMois, addDays, fromISODate, toISODate } from './format';

// ---------- Étapes ----------

export const ETAPES_DEFAUT = ['Reçue', 'Coupe', 'Assemblage', 'Essayage', 'Retouches', 'Prête', 'Livrée'];

export function initEtapes(modele: string[], recueLe: string | null): EtapeCommande[] {
  return modele.map((libelle, ordre) => ({ libelle, ordre, fait_le: ordre === 0 ? recueLe : null }));
}

/** Index de l'étape « Prête » (avant-dernière par défaut). */
export function indexPrete(etapes: { libelle: string }[]): number {
  const i = etapes.findIndex((e) => e.libelle === 'Prête');
  return i >= 0 ? i : Math.max(0, etapes.length - 2);
}

export function indexLivree(etapes: { libelle: string }[]): number {
  return etapes.length - 1;
}

/** Avance d'une étape et horodate. Renvoie null si déjà livrée. */
export function avancerEtape(c: Pick<Commande, 'statut_index' | 'etapes'>, maintenant: string) {
  const last = c.etapes.length - 1;
  if (c.statut_index >= last) return null;
  const statut_index = c.statut_index + 1;
  const etapes = c.etapes.map((e) => (e.ordre === statut_index ? { ...e, fait_le: maintenant } : e));
  return { statut_index, etapes };
}

/** Revient à l'étape `i` (étape passée) : les étapes suivantes perdent leur horodatage. */
export function revenirEtape(c: Pick<Commande, 'statut_index' | 'etapes'>, i: number) {
  if (i < 0 || i >= c.statut_index) return null;
  const etapes = c.etapes.map((e) => (e.ordre > i ? { ...e, fait_le: null } : e));
  return { statut_index: i, etapes };
}

// ---------- Gabarits de mesures (exactement le prototype) ----------

export const GABARITS: Record<Genre, string[]> = {
  F: ['Épaule', 'Poitrine', 'Dessous poitrine', 'Taille', 'Hanches', 'Long. robe', 'Long. manche', 'Tour de bras', 'Encolure', 'Long. taille-genou'],
  H: ['Épaule', 'Poitrine', 'Taille', 'Long. veste', 'Long. manche', 'Tour de cou', 'Long. pantalon', 'Tour cuisse', 'Bas pantalon', 'Entrejambe'],
  E: ['Épaule', 'Poitrine', 'Taille', 'Hanches', 'Long. robe', 'Long. manche', 'Encolure', 'Tour de bras'],
};

export const GENRE_LIBELLE: Record<Genre, string> = { F: 'Femme', H: 'Homme', E: 'Enfant' };

export function champsGabarit(g: Genre, valeurs: (number | null)[] = []): ChampMesure[] {
  return GABARITS[g].map((label, ordre) => ({ label, valeur_cm: valeurs[ordre] ?? null, ordre, perso: false }));
}

/** Ajoute un champ perso en fin de liste. */
export function ajouterChampPerso(champs: ChampMesure[], label: string): ChampMesure[] {
  const l = label.trim();
  if (!l) return champs;
  const ordre = champs.reduce((m, c) => Math.max(m, c.ordre), -1) + 1;
  return [...champs, { label: l, valeur_cm: null, ordre, perso: true }];
}

// ---------- Argent ----------

export function totalRecu(paiements: Pick<Paiement, 'montant' | 'statut' | 'deleted_at'>[]): number {
  return paiements.filter((p) => p.statut === 'recu' && !p.deleted_at).reduce((s, p) => s + p.montant, 0);
}

export function reste(prixTotal: number, paiements: Pick<Paiement, 'montant' | 'statut' | 'deleted_at'>[]): number {
  return Math.max(0, prixTotal - totalRecu(paiements));
}

/** Reste et % d'acompte du formulaire « Nouvelle commande » (logique du prototype). */
export function resteEtPct(prix: number, acompte: number): { reste: number; pct: number } {
  return { reste: Math.max(0, prix - acompte), pct: prix ? Math.round((acompte / prix) * 100) : 0 };
}

// ---------- État d'une commande ----------

export type EtatCommande = 'cours' | 'late' | 'pret' | 'livree';

export function etatCommande(c: Pick<Commande, 'statut_index' | 'etapes' | 'date_remise'>, aujourdhui: ISODate): EtatCommande {
  const iPrete = indexPrete(c.etapes);
  if (c.statut_index >= indexLivree(c.etapes)) return 'livree';
  if (c.statut_index >= iPrete) return 'pret';
  if (c.date_remise < aujourdhui) return 'late';
  return 'cours';
}

export function compteurs(cs: Pick<Commande, 'statut_index' | 'etapes' | 'date_remise' | 'deleted_at'>[], aujourdhui: ISODate) {
  const r = { cours: 0, late: 0, pret: 0, livree: 0 };
  for (const c of cs) if (!c.deleted_at) r[etatCommande(c, aujourdhui)]++;
  return r;
}

/** Libellé d'échéance d'une carte d'accueil. */
export function libelleEcheance(c: Pick<Commande, 'statut_index' | 'etapes' | 'date_remise'>, aujourdhui: ISODate): string {
  const etat = etatCommande(c, aujourdhui);
  const d = diffDays(aujourdhui, c.date_remise);
  if (etat === 'late') return `En retard de ${-d} j`;
  if (etat === 'pret' || etat === 'livree') return `Livraison ${fmtJourMois(c.date_remise)}`;
  if (d === 0) return `Aujourd’hui · ${fmtJourMois(c.date_remise)}`;
  if (d === 1) return `Demain · ${fmtJourMois(c.date_remise)}`;
  return fmtJourMois(c.date_remise);
}

/** Sous-titre du détail : « remise demain 14 déc. ». */
export function libelleRemise(dateRemise: ISODate, aujourdhui: ISODate): string {
  const d = diffDays(aujourdhui, dateRemise);
  if (d === 0) return `remise aujourd’hui ${fmtJourMois(dateRemise)}`;
  if (d === 1) return `remise demain ${fmtJourMois(dateRemise)}`;
  if (d < 0) return `remise ${fmtJourMois(dateRemise)} · en retard de ${-d} j`;
  return `remise le ${fmtJourMois(dateRemise)}`;
}

/**
 * Tri de l'accueil : par proximité de l'échéance — une commande en retard de N jours
 * est classée comme une commande due dans N jours, et passe devant à égalité.
 * Voir docs/DECISIONS.md (conciliation « en retard d'abord » / ordre du prototype).
 */
export function trierCommandes<T extends Pick<Commande, 'statut_index' | 'etapes' | 'date_remise' | 'numero'>>(cs: T[], aujourdhui: ISODate): T[] {
  const cle = (c: T) => {
    const d = diffDays(aujourdhui, c.date_remise);
    const late = etatCommande(c, aujourdhui) === 'late';
    return Math.abs(d) * 2 + (late ? 0 : 1);
  };
  return [...cs].sort((a, b) => cle(a) - cle(b) || a.numero.localeCompare(b.numero));
}

export type Filtre = 'all' | 'cours' | 'late' | 'pret';

export function filtrerCommandes<T extends Pick<Commande, 'statut_index' | 'etapes' | 'date_remise'>>(cs: T[], f: Filtre, aujourdhui: ISODate): T[] {
  return cs.filter((c) => {
    const e = etatCommande(c, aujourdhui);
    if (e === 'livree') return false;
    return f === 'all' || e === f;
  });
}

/** Couleurs de badge et de date de l'accueil (prototype Main). */
export function couleursCarte(etat: EtatCommande) {
  return {
    badgeBg: etat === 'late' ? '#FDECEA' : etat === 'pret' || etat === 'livree' ? '#E3F5EB' : '#E6EEF8',
    badgeFg: etat === 'late' ? '#9A1F12' : etat === 'pret' || etat === 'livree' ? '#0B6B3F' : '#1B4F8F',
    dateColor: etat === 'late' ? '#B42318' : '#5B5750',
  };
}

/** Description courte d'une carte : deux premiers segments (« Robe kaba, pagne wax bleu »). */
export function descriptionCarte(description: string): string {
  return description
    .split(',')
    .slice(0, 2)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
}

/** Bloc « Modèle » du détail : segments après le premier, capitalisés. */
export function detailModele(description: string): string {
  const seg = description.split(',').map((s) => s.trim()).filter(Boolean);
  const r = (seg.length > 1 ? seg.slice(1) : seg).join(', ');
  return r ? r[0]!.toUpperCase() + r.slice(1) : '';
}

/** Libellé court dérivé d'une description : premier segment. */
export function titreDepuisDescription(description: string): string {
  const s = description.split(/[,+]/)[0]!.trim();
  return s || 'Commande';
}

/** Numéro séquentiel « AAAA-NNN ». */
export function prochainNumero(numeros: string[], annee: number): string {
  const prefix = `${annee}-`;
  const max = numeros.filter((n) => n.startsWith(prefix)).reduce((m, n) => Math.max(m, parseInt(n.slice(prefix.length), 10) || 0), 0);
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

/** Notifications locales J-2, J-1, jour J (à 8 h). Seules les dates futures sont gardées. */
export function rappelsEcheance(dateRemise: ISODate, maintenant: Date): { quand: Date; libelle: 'J-2' | 'J-1' | 'J' }[] {
  const res: { quand: Date; libelle: 'J-2' | 'J-1' | 'J' }[] = [];
  for (const [n, libelle] of [[2, 'J-2'], [1, 'J-1'], [0, 'J']] as const) {
    const d = fromISODate(addDays(dateRemise, -n));
    d.setHours(8, 0, 0, 0);
    if (d.getTime() > maintenant.getTime()) res.push({ quand: d, libelle });
  }
  return res;
}

// ---------- Caisse ----------

export type Periode = 'sem' | 'mois';

/** Bornes [debut, fin] incluses ; semaine = lundi → dimanche. */
export function bornesPeriode(per: Periode, aujourdhui: ISODate): { debut: ISODate; fin: ISODate } {
  const d = fromISODate(aujourdhui);
  if (per === 'sem') {
    const dow = (d.getDay() + 6) % 7; // lundi = 0
    const debut = addDays(aujourdhui, -dow);
    return { debut, fin: addDays(debut, 6) };
  }
  const debut = toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
  const fin = toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  return { debut, fin };
}

export function encaissePeriode(ps: Pick<Paiement, 'montant' | 'statut' | 'date' | 'deleted_at'>[], debut: ISODate, fin: ISODate): number {
  return ps.filter((p) => p.statut === 'recu' && !p.deleted_at && p.date >= debut && p.date <= fin).reduce((s, p) => s + p.montant, 0);
}

/**
 * Barres de la caisse : encaissé par jour (semaine, 7 barres) ou par semaine (mois).
 * Hauteur max 36 px ; la barre contenant aujourd'hui est jaune.
 */
export function barresCaisse(ps: Pick<Paiement, 'montant' | 'statut' | 'date' | 'deleted_at'>[], per: Periode, aujourdhui: ISODate) {
  const { debut, fin } = bornesPeriode(per, aujourdhui);
  const seaux: { debut: ISODate; fin: ISODate; label: string }[] = [];
  if (per === 'sem') {
    const jours = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
    for (let i = 0; i < 7; i++) seaux.push({ debut: addDays(debut, i), fin: addDays(debut, i), label: jours[i]! });
  } else {
    let s = debut;
    let n = 1;
    while (s <= fin) {
      const e = addDays(s, 6) > fin ? fin : addDays(s, 6);
      seaux.push({ debut: s, fin: e, label: `S${n++}` });
      s = addDays(e, 1);
    }
  }
  const vals = seaux.map((b) => encaissePeriode(ps, b.debut, b.fin));
  const max = Math.max(...vals, 0);
  return seaux.map((b, i) => ({
    label: b.label,
    montant: vals[i]!,
    h: max ? Math.round((vals[i]! / max) * 36) : 0,
    c: aujourdhui >= b.debut && aujourdhui <= b.fin ? '#F3C96B' : 'rgba(255,255,255,.45)',
  }));
}

// ---------- Équipe ----------

/** Charge = tâches / 5, plafonnée à 100 % ; ocre au-delà de 60 %. */
export function chargeMembre(nbTaches: number) {
  const charge = Math.min(100, Math.round((nbTaches / 5) * 100));
  return { charge, chargeC: charge > 60 ? '#D9822B' : '#155E4A', note: charge >= 40 ? 'chargé' : 'dispo' };
}

// ---------- Paliers & blocage doux ----------

export const LIMITE_CLIENTS_GRATUIT = 20;

/** Placeholder imposé : prix non fournis (voir docs/TODO-PRODUIT.md). */
export const PRIX_PALIERS: Record<'gratuit' | 'atelier' | 'pro', { mensuel: string; montant: number | null }> = {
  gratuit: { mensuel: '0 F', montant: 0 },
  atelier: { mensuel: '[PRIX]', montant: null },
  pro: { mensuel: '[PRIX]', montant: null },
};

export function blocageDoux(palier: 'gratuit' | 'atelier' | 'pro', nbClients: number) {
  const bloque = palier === 'gratuit' && nbClients > LIMITE_CLIENTS_GRATUIT;
  return { bloque, lienPaiement: !bloque, rappels: !bloque };
}

/** Palier réellement ouvert : un abonnement échu revient au Gratuit (dernier jour inclus). */
export function palierEffectif(a: { palier: 'gratuit' | 'atelier' | 'pro'; date_expiration: ISODate | null } | null | undefined, aujourdhui: ISODate): 'gratuit' | 'atelier' | 'pro' {
  if (!a || a.palier === 'gratuit') return 'gratuit';
  return a.date_expiration && a.date_expiration < aujourdhui ? 'gratuit' : a.palier;
}

/** Mesure plausible, en cm (vide accepté). */
export function mesureValide(v: number | null): boolean {
  return v === null || (v > 0 && v <= 300);
}

/** Date de relance d'abonnement : 3 jours avant l'expiration. */
export function dateRelanceAbonnement(fin: ISODate): ISODate {
  return addDays(fin, -3);
}

export function finAbonnement(debut: ISODate, periode: 'mensuel' | 'annuel'): ISODate {
  const d = fromISODate(debut);
  if (periode === 'mensuel') d.setMonth(d.getMonth() + 1);
  else d.setFullYear(d.getFullYear() + 1);
  return toISODate(d);
}

/** Annuel : 2 mois offerts → 10 × le mensuel. */
export function montantAbonnement(mensuel: number, periode: 'mensuel' | 'annuel'): number {
  return periode === 'annuel' ? mensuel * 10 : mensuel;
}

// ---------- Tâches de l'équipe (prototype Equipe) ----------

/** Échéance courte d'une tâche : « en retard », « aujourd’hui », « demain », « 20 déc. ». */
export function echeanceTache(dateRemise: ISODate, aujourdhui: ISODate): string {
  const d = diffDays(aujourdhui, dateRemise);
  if (d < 0) return 'en retard';
  if (d === 0) return 'aujourd’hui';
  if (d === 1) return 'demain';
  return fmtJourMois(dateRemise);
}

/** Titre court d'une tâche : sans la quantité (« Chemises ×2 » → « Chemises »). */
export function titreTache(titre: string): string {
  return titre.replace(/\s*[×x]\s*\d+\s*$/i, '').trim();
}

/** Précision du modèle pour la vue tailleur : 2ᵉ segment de la description, en minuscule (« pagne wax bleu »). */
export function precisionModele(description: string): string {
  const s = description.split(/[,+]/).map((x) => x.trim()).filter(Boolean)[1] ?? '';
  return s ? s[0]!.toLowerCase() + s.slice(1) : '';
}

/** Couleurs du badge d'échéance (vue tailleur) et de la pastille (vue patron). */
export function couleursTache(c: Pick<Commande, 'statut_index' | 'etapes' | 'date_remise'>, aujourdhui: ISODate) {
  const etat = etatCommande(c, aujourdhui);
  const d = diffDays(aujourdhui, c.date_remise);
  const point = etat === 'late' ? '#B42318' : etat === 'pret' || etat === 'livree' ? '#0B6B3F' : '#1B4F8F';
  const badge = etat === 'late' ? { bg: '#FDECEA', fg: '#9A1F12' } : d <= 1 ? { bg: '#FFF1E0', fg: '#8A4B10' } : { bg: '#E6EEF8', fg: '#1B4F8F' };
  return { point, ...badge };
}
