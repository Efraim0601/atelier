import { fmtTelephone, GENRE_LIBELLE, normaliser, reste, type Client, type Commande, type JeuMesures, type Paiement } from '@atelier/core';

export interface LigneClient extends Client {
  tel: string;
  info: string;
  mes: number;
  nbCommandes: number;
  reste: number;
  /** Clé de recherche normalisée (nom + chiffres du téléphone). */
  cle: string;
  chiffres: string;
}

/** Lignes de la liste Clients : dérivés (nb commandes, reste dû, nb jeux), ordre du prototype. */
export function lignesClients(clients: Client[], jeux: JeuMesures[], commandes: Commande[], paiements: Paiement[]): LigneClient[] {
  const vivants = clients.filter((c) => !c.deleted_at);
  const parId = new Map(vivants.map((c) => [c.id, c]));
  const nbJeux = new Map<string, number>();
  for (const j of jeux) if (!j.deleted_at) nbJeux.set(j.client_id, (nbJeux.get(j.client_id) ?? 0) + 1);
  const pay = new Map<string, Paiement[]>();
  for (const p of paiements) pay.set(p.commande_id, [...(pay.get(p.commande_id) ?? []), p]);
  const nbCmd = new Map<string, number>();
  const du = new Map<string, number>();
  for (const c of commandes) {
    if (c.deleted_at) continue;
    nbCmd.set(c.client_id, (nbCmd.get(c.client_id) ?? 0) + 1);
    du.set(c.client_id, (du.get(c.client_id) ?? 0) + reste(c.prix_total, pay.get(c.id) ?? []));
  }
  const lignes = vivants.map((c): LigneClient => {
    const n = nbCmd.get(c.id) ?? 0;
    const parent = c.parent_id ? parId.get(c.parent_id) : undefined;
    const tel = c.telephone ? fmtTelephone(c.telephone) : parent ? `via ${parent.nom}` : '—';
    return {
      ...c,
      tel,
      info: `${GENRE_LIBELLE[c.genre]} · ${n} commande${n > 1 ? 's' : ''}`,
      mes: nbJeux.get(c.id) ?? 0,
      nbCommandes: n,
      reste: du.get(c.id) ?? 0,
      cle: normaliser(c.nom),
      chiffres: (c.telephone ?? '').replace(/\D/g, ''),
    };
  });
  return ordonner(lignes);
}

/** Ordre alphabétique ; une fiche rattachée (enfant, tiers) suit immédiatement sa fiche parente. */
export function ordonner<T extends Client>(lignes: T[]): T[] {
  const tri = (a: T, b: T) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' });
  const ids = new Set(lignes.map((l) => l.id));
  const racines = lignes.filter((l) => !l.parent_id || !ids.has(l.parent_id)).sort(tri);
  const enfants = new Map<string, T[]>();
  for (const l of lignes) if (l.parent_id && ids.has(l.parent_id)) enfants.set(l.parent_id, [...(enfants.get(l.parent_id) ?? []), l]);
  const out: T[] = [];
  const ajouter = (l: T) => {
    out.push(l);
    for (const e of (enfants.get(l.id) ?? []).sort(tri)) ajouter(e);
  };
  racines.forEach(ajouter);
  return out;
}

/** Recherche instantanée sur nom et numéro (insensible aux accents, à la casse et aux espaces). */
export function rechercher(lignes: LigneClient[], q: string): LigneClient[] {
  const n = normaliser(q);
  if (!n) return lignes;
  const chiffres = q.replace(/\D/g, '');
  return lignes.filter((c) => c.cle.includes(n) || (chiffres.length >= 2 && (c.chiffres.includes(chiffres) || c.chiffres.slice(3).includes(chiffres))));
}
