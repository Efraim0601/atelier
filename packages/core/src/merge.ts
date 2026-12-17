import type { Conflit, ISODateTime, TableName } from './types';

/** Champs jamais écrasés silencieusement : un conflit est consigné à la place. */
export const CHAMPS_PROTEGES: Partial<Record<TableName, string[]>> = {
  paiement: ['montant', 'statut'],
  commande: ['prix_total'],
};

/** Colonnes techniques exclues de la fusion champ par champ. */
export const CHAMPS_META = new Set(['id', 'atelier_id', 'created_at', 'updated_at', 'version', 'field_updated_at', 'conflits', 'base_fua', 'synced_at']);

export type Row = Record<string, unknown> & {
  id: string;
  updated_at: ISODateTime;
  version: number;
  field_updated_at?: Record<string, ISODateTime>;
  conflits?: Conflit[];
};

export function egal(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Prépare une écriture locale : incrémente la version, horodate les champs modifiés. */
export function stamp<T extends Row>(avant: T | undefined, apres: T, maintenant: ISODateTime): T {
  const fua: Record<string, ISODateTime> = { ...(avant?.field_updated_at ?? {}) };
  for (const k of Object.keys(apres)) {
    if (CHAMPS_META.has(k)) continue;
    if (!avant || !egal(avant[k], apres[k])) fua[k] = maintenant;
  }
  return { ...apres, updated_at: maintenant, version: (avant?.version ?? 0) + 1, field_updated_at: fua };
}

function ts(r: Row, f: string): string {
  return r.field_updated_at?.[f] ?? r.updated_at;
}

/**
 * Fusion trois voies au niveau champ.
 * - `courant` : la ligne stockée du côté qui fusionne (serveur au push, téléphone au pull) ;
 * - `entrant` : la ligne reçue ;
 * - `baseFua` : horodatages par champ connus de l'émetteur lors de sa dernière synchro.
 *
 * Champ ordinaire : la plus récente écriture gagne.
 * Champ protégé modifié des deux côtés depuis la base avec des valeurs différentes :
 * la valeur courante est conservée et un conflit est ajouté (badge « à vérifier »).
 */
export function mergeRow(table: TableName, courant: Row | undefined, entrant: Row, baseFua?: Record<string, ISODateTime> | null): { row: Row; nouveauxConflits: Conflit[] } {
  if (!courant) return { row: { ...entrant }, nouveauxConflits: [] };
  const proteges = new Set(CHAMPS_PROTEGES[table] ?? []);
  const row: Row = { ...courant };
  const fua: Record<string, ISODateTime> = { ...(courant.field_updated_at ?? {}) };
  const nouveauxConflits: Conflit[] = [];
  let change = false;
  const champs = new Set([...Object.keys(courant), ...Object.keys(entrant)]);
  for (const f of champs) {
    if (CHAMPS_META.has(f)) continue;
    if (!(f in entrant)) continue;
    if (egal(courant[f], entrant[f])) {
      if (ts(entrant, f) > ts(courant, f)) fua[f] = ts(entrant, f);
      continue;
    }
    const tE = ts(entrant, f);
    const tC = ts(courant, f);
    if (proteges.has(f) && baseFua !== undefined) {
      const base = baseFua?.[f];
      const entrantAChange = base === undefined ? true : tE !== base;
      const courantAChange = base === undefined ? true : tC !== base;
      if (entrantAChange && courantAChange) {
        nouveauxConflits.push({ champ: f, local: entrant[f], distant: courant[f], detecte_le: tE > tC ? tE : tC });
        continue; // aucune valeur n'écrase l'autre
      }
      if (!entrantAChange) continue; // seul le courant a changé : on le garde
      row[f] = entrant[f];
      fua[f] = tE;
      change = true;
      continue;
    }
    if (tE > tC) {
      row[f] = entrant[f];
      fua[f] = tE;
      change = true;
    }
  }
  const conflits = dedupeConflits([...(courant.conflits ?? []), ...(entrant.conflits ?? []), ...nouveauxConflits]);
  row.field_updated_at = fua;
  row.conflits = conflits;
  row.version = Math.max(courant.version, entrant.version) + (nouveauxConflits.length || change ? 1 : 0);
  row.updated_at = [courant.updated_at, entrant.updated_at].sort().pop()!;
  return { row, nouveauxConflits };
}

function dedupeConflits(cs: Conflit[]): Conflit[] {
  const vus = new Set<string>();
  return cs.filter((c) => {
    const k = `${c.champ}|${JSON.stringify(c.local)}|${JSON.stringify(c.distant)}`;
    if (vus.has(k)) return false;
    vus.add(k);
    return true;
  });
}

/** Résout un conflit en choisissant une valeur. */
export function resoudreConflit<T extends Row>(r: T, champ: string, valeur: unknown, maintenant: ISODateTime): T {
  const apres = { ...r, [champ]: valeur, conflits: (r.conflits ?? []).filter((c) => c.champ !== champ) } as T;
  return stamp(r, apres, maintenant);
}
