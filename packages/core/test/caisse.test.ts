import { describe, expect, it } from 'vitest';
import { lignesRecouvrement, regrouperParClient, resteARecouvrer } from '../src/caisse';
import { initEtapes, ETAPES_DEFAUT } from '../src/metier';
import type { Client, Commande, Paiement } from '../src/types';

const base = { atelier_id: 'a', created_at: '', updated_at: '', deleted_at: null, version: 1 };
const client = (id: string, nom: string): Client => ({ ...base, id, nom, civilite: null, telephone: null, genre: 'F', notes: null, couleur_avatar: '', parent_id: null });
const cmd = (id: string, client_id: string, titre: string, statut: number, remise: string, prix: number, livree_le: string | null = null): Commande => ({
  ...base, id, numero: id, client_id, titre, description: titre, photo_modele_url: null, photo_tissu_url: null, jeu_mesures_id: null,
  date_remise: remise, prix_total: prix, statut_index: statut, assigne_a: null, etapes: initEtapes(ETAPES_DEFAUT, null), livree_le,
});
const pay = (commande_id: string, montant: number): Paiement => ({ ...base, id: commande_id + montant, commande_id, type: 'acompte', montant, moyen: 'especes', statut: 'recu', ref_transaction: null, date: '2026-12-01', a_distance: false });

describe('qui me doit combien', () => {
  it('reprend les lignes du prototype', () => {
    const clients = new Map(['f', 't', 'a', 'e', 'n', 'x', 'z'].map((k) => [k, client(k, k.toUpperCase())]));
    const cs = [
      cmd('1', 'f', 'Costume', 1, '2026-12-11', 88000),
      cmd('2', 't', 'Boubou brodé', 2, '2026-12-20', 53000),
      cmd('3', 'a', 'Robe kaba', 3, '2026-12-14', 45000),
      cmd('4', 'e', 'Chemises ×2', 0, '2026-12-22', 24000),
      cmd('5', 'n', 'Ensemble', 6, '2026-12-10', 32000, '2026-12-10T17:00:00Z'),
      cmd('6', 'x', 'Jupe', 6, '2026-11-01', 10000, '2026-11-01T17:00:00Z'), // livrée hors période
      cmd('7', 'z', 'Kaba', 5, '2026-12-13', 9000), // prête, reste dû
      cmd('8', 'z', 'Robe', 6, '2026-12-01', 9000, '2026-12-01T10:00:00Z'), // livrée non soldée
      cmd('9', 'z', 'Pagne', 2, '2026-12-13', 7000), // remise aujourd'hui
      cmd('10', 'z', 'Essai', 3, '2026-12-13', 6000), // essayage aujourd'hui
      cmd('11', 'z', 'Veste', 2, '2026-12-14', 5000), // remise demain
      { ...cmd('12', 'z', 'Supprimée', 2, '2026-12-14', 5000), deleted_at: 'x' },
      cmd('13', 'inconnu', 'X', 2, '2026-12-14', 5000),
    ];
    const ps = [pay('1', 48000), pay('2', 28000), pay('3', 30000), pay('4', 16000), pay('5', 32000), pay('6', 10000), { ...pay('2', 1), deleted_at: 'x' }];
    const l = lignesRecouvrement(cs, clients, ps, '2026-12-13', '2026-12-07', '2026-12-13');
    expect(l.slice(0, 4).map((x) => [x.client.nom, x.reste, x.info, x.c])).toEqual([
      ['F', 40000, 'Costume · en retard de 2 j', '#B42318'],
      ['T', 25000, 'Boubou brodé · remise 20 déc.', '#5B5750'],
      ['A', 15000, 'Robe kaba · essayage demain', '#5B5750'],
      ['Z', 9000, 'Kaba · prête', '#5B5750'],
    ]);
    const infos = l.map((x) => x.info);
    expect(infos).toContain('Robe · livrée');
    expect(infos).toContain('Pagne · remise aujourd’hui');
    expect(infos).toContain('Essai · essayage aujourd’hui');
    expect(infos).toContain('Veste · remise demain');
    expect(infos).toContain('Chemises ×2 · remise 22 déc.');
    expect(l.at(-1)).toMatchObject({ reste: 0, info: 'Ensemble · livrée, soldée', c: '#0B6B3F' });
    expect(infos).not.toContain('Jupe · livrée, soldée');
    expect(resteARecouvrer(l)).toBe(40000 + 25000 + 15000 + 8000 + 9000 + 9000 + 7000 + 6000 + 5000);

    // Une ligne par client : Z cumule ses 5 commandes, l'info est celle du plus gros reste.
    const g = regrouperParClient(l);
    expect(g.map((x) => [x.client.nom, x.reste])).toEqual([
      ['F', 40000],
      ['Z', 36000],
      ['T', 25000],
      ['A', 15000],
      ['E', 8000],
      ['N', 0],
    ]);
    expect(g[1]!.info).toBe('Kaba · prête');
    expect(resteARecouvrer(g)).toBe(resteARecouvrer(l));
    // À reste égal : ordre alphabétique.
    expect(regrouperParClient([l[4]!, { ...l[4]!, client: client('b', 'B') }]).map((x) => x.client.nom)).toEqual(['B', l[4]!.client.nom]);
  });
});
