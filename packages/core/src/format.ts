import type { ISODate } from './types';

/** « 45 000 » — séparateur de milliers espace, exactement comme `fmt()` du prototype. */
export function fmtMontant(n: number): string {
  return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** « 45 000 F » */
export function fmtF(n: number): string {
  return `${fmtMontant(n)} F`;
}

/** Lit un montant saisi (« 45 000 », « 45000F ») → entier FCFA. */
export function parseMontant(s: string | number | null | undefined): number {
  return parseInt(String(s ?? '').replace(/\D/g, ''), 10) || 0;
}

export const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Date locale → 'YYYY-MM-DD'. */
export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${j}`;
}

/** 'YYYY-MM-DD' → Date locale à minuit. */
export function fromISODate(s: ISODate): Date {
  return new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Nombre de jours de `a` à `b` (b - a), indépendant des changements d'heure. */
export function diffDays(a: ISODate, b: ISODate): number {
  const ua = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const ub = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((ub - ua) / 86400000);
}

/** « 14 déc. » */
export function fmtJourMois(s: ISODate): string {
  const d = fromISODate(s);
  return `${d.getDate()} ${MOIS_COURTS[d.getMonth()]}`;
}

/** « 27 déc. 2026 » */
export function fmtDateLongue(s: ISODate): string {
  const d = fromISODate(s);
  return `${d.getDate()} ${MOIS_COURTS[d.getMonth()]} ${d.getFullYear()}`;
}

/** « 18:42 » */
export function fmtHeure(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Salutation selon l'heure : « Bonsoir, » à partir de 18 h, « Bonjour, » sinon. */
export function salutation(d: Date): string {
  return d.getHours() >= 18 || d.getHours() < 4 ? 'Bonsoir,' : 'Bonjour,';
}

// ---------- Téléphones (Cameroun) ----------

/** Saisie libre → E.164 « +2376XXXXXXXX ». Renvoie null si invalide. */
export function toE164(saisie: string | null | undefined): string | null {
  if (!saisie) return null;
  let d = saisie.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 9) d = '237' + d;
  if (d.length === 12 && d.startsWith('237')) return '+' + d;
  return null;
}

/** E.164 → affichage « 6 77 12 34 56 ». */
export function fmtTelephone(e164: string | null | undefined): string {
  if (!e164) return '';
  let d = e164.replace(/\D/g, '');
  if (d.startsWith('237') && d.length === 12) d = d.slice(3);
  if (d.length !== 9) return e164;
  return `${d[0]} ${d.slice(1, 3)} ${d.slice(3, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)}`;
}

/** Lien wa.me (numéro sans « + »). */
export function waLink(e164: string | null | undefined, texte?: string): string {
  const num = (e164 ?? '').replace(/\D/g, '');
  const base = `https://wa.me/${num}`;
  return texte ? `${base}?text=${encodeURIComponent(texte)}` : base;
}

// ---------- Noms ----------

/** « Abena Clarisse » → « AC » ; « Paul (apprenti) » → « P ». */
export function initiales(nom: string): string {
  const mots = nom
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return mots
    .slice(0, 2)
    .map((m) => m[0]!.toUpperCase())
    .join('');
}

/** « Mme Abena » — civilité + premier mot du nom (messages WhatsApp, page publique). */
export function nomCourt(nom: string, civilite?: string | null): string {
  const premier = nom.trim().split(/\s+/)[0]!;
  return civilite ? `${civilite} ${premier}` : premier;
}

/** « Mme Abena Clarisse » */
export function nomComplet(nom: string, civilite?: string | null): string {
  return civilite ? `${civilite} ${nom}` : nom;
}

/** « Abena Clarisse » → « Abena C. » */
export function nomAbrege(nom: string): string {
  const mots = nom.trim().split(/\s+/);
  if (mots.length < 2) return nom;
  return `${mots[0]} ${mots[1]![0]}.`;
}

/** Recherche insensible aux accents, à la casse et aux espaces. */
export function normaliser(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '');
}

/** Valeur en cm : « 38 », « 38,5 ». */
export function fmtCm(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  return String(Math.round(v * 10) / 10).replace('.', ',');
}

export function parseCm(s: string): number | null {
  const t = s.replace(',', '.').replace(/[^\d.]/g, '');
  if (!t) return null;
  const n = parseFloat(t);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

/** « 0:42 » */
export function fmtDuree(s: number | null | undefined): string {
  const t = Math.max(0, Math.round(s ?? 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
