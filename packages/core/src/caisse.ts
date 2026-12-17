import type { Client, Commande, ISODate, Paiement } from './types';
import { diffDays, fmtJourMois } from './format';
import { etatCommande, reste } from './metier';

export interface LigneRecouvrement {
  commande: Commande;
  client: Client;
  reste: number;
  info: string;
  c: string;
}

/**
 * « Qui me doit combien » : commandes avec un reste dû (non livrées, ou livrées non soldées),
 * plus les commandes livrées et soldées pendant la période (« livrée, soldée »).
 * Tri par montant décroissant.
 */
export function lignesRecouvrement(
  commandes: Commande[],
  clients: Map<string, Client>,
  paiements: Paiement[],
  aujourdhui: ISODate,
  debut: ISODate,
  fin: ISODate,
): LigneRecouvrement[] {
  const parCommande = new Map<string, Paiement[]>();
  for (const p of paiements) {
    if (p.deleted_at) continue;
    const l = parCommande.get(p.commande_id) ?? [];
    l.push(p);
    parCommande.set(p.commande_id, l);
  }
  const lignes: LigneRecouvrement[] = [];
  for (const c of commandes) {
    if (c.deleted_at) continue;
    const client = clients.get(c.client_id);
    if (!client) continue;
    const r = reste(c.prix_total, parCommande.get(c.id) ?? []);
    const etat = etatCommande(c, aujourdhui);
    const livreeLe = c.livree_le?.slice(0, 10) ?? null;
    if (r <= 0) {
      if (etat === 'livree' && livreeLe && livreeLe >= debut && livreeLe <= fin) {
        lignes.push({ commande: c, client, reste: 0, info: `${c.titre} · livrée, soldée`, c: '#0B6B3F' });
      }
      continue;
    }
    lignes.push({ commande: c, client, reste: r, ...infoLigne(c, etat, aujourdhui) });
  }
  return lignes.sort((a, b) => b.reste - a.reste || a.client.nom.localeCompare(b.client.nom));
}

function infoLigne(c: Commande, etat: ReturnType<typeof etatCommande>, aujourdhui: ISODate): { info: string; c: string } {
  const d = diffDays(aujourdhui, c.date_remise);
  if (etat === 'late') return { info: `${c.titre} · en retard de ${-d} j`, c: '#B42318' };
  if (etat === 'livree') return { info: `${c.titre} · livrée`, c: '#5B5750' };
  if (etat === 'pret') return { info: `${c.titre} · prête`, c: '#5B5750' };
  const etape = c.etapes[c.statut_index]?.libelle;
  if (d === 1) return { info: `${c.titre} · ${etape === 'Essayage' ? 'essayage' : 'remise'} demain`, c: '#5B5750' };
  if (d === 0) return { info: `${c.titre} · ${etape === 'Essayage' ? 'essayage' : 'remise'} aujourd’hui`, c: '#5B5750' };
  return { info: `${c.titre} · remise ${fmtJourMois(c.date_remise)}`, c: '#5B5750' };
}

/** Reste à recouvrer total. */
export function resteARecouvrer(lignes: LigneRecouvrement[]): number {
  return lignes.reduce((s, l) => s + l.reste, 0);
}

/**
 * Une ligne par client, comme le prototype. Entrée triée par reste décroissant (lignesRecouvrement) :
 * la commande au plus gros reste porte l'info, les restes du client s'additionnent.
 */
export function regrouperParClient(lignes: LigneRecouvrement[]): LigneRecouvrement[] {
  const m = new Map<string, LigneRecouvrement>();
  for (const l of lignes) {
    const deja = m.get(l.client.id);
    if (deja) deja.reste += l.reste;
    else m.set(l.client.id, { ...l });
  }
  return [...m.values()].sort((a, b) => b.reste - a.reste || a.client.nom.localeCompare(b.client.nom));
}
