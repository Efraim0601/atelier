import { describe, expect, it } from 'vitest';
import { lignesClients, rechercher, ordonner } from './clients';
import { seedData } from '../demo/seed';
import type { Client } from '@atelier/core';

const d = seedData('2026-12-13');

describe('clients', () => {
  const lignes = lignesClients(d.client, d.jeu_mesures, d.commande, d.paiement);
  it('reprend la liste du prototype, dans le même ordre', () => {
    expect(lignes.map((l) => [l.nom, l.tel, l.info, l.mes, l.reste])).toEqual([
      ['Abena Clarisse', '6 77 12 34 56', 'Femme · 3 commandes', 2, 15000],
      ['Essomba Jean', '6 99 80 11 22', 'Homme · 1 commande', 1, 8000],
      ['Fotso Patrick', '6 55 43 21 09', 'Homme · 5 commandes', 3, 40000],
      ['Nkolo Sandrine', '6 70 55 66 77', 'Femme · 2 commandes', 1, 0],
      ['Tchouta Rose', '6 94 10 20 30', 'Femme · 4 commandes', 2, 25000],
      ['Mbarga Lucie (fille)', 'via Tchouta Rose', 'Enfant · 1 commande', 1, 0],
    ]);
  });
  it('recherche nom (accents, casse, espaces) et numéro', () => {
    expect(rechercher(lignes, 'fot').map((l) => l.nom)).toEqual(['Fotso Patrick']);
    expect(rechercher(lignes, 'ABÉNA').map((l) => l.nom)).toEqual(['Abena Clarisse']);
    expect(rechercher(lignes, '6 77 12').map((l) => l.nom)).toEqual(['Abena Clarisse']);
    expect(rechercher(lignes, '237699').map((l) => l.nom)).toEqual(['Essomba Jean']);
    expect(rechercher(lignes, '')).toHaveLength(6);
  });
  it('< 50 ms sur 1 000 fiches', () => {
    const base = d.client[0]!;
    const many: Client[] = Array.from({ length: 1000 }, (_, i) => ({ ...base, id: `c${i}`, nom: `Client ${i} Ngono`, telephone: `+2376${String(i).padStart(8, '0')}` }));
    const ls = lignesClients(many, [], [], []);
    const t0 = performance.now();
    for (const q of ['ngono', '6 00 00 05', 'client 99', 'zzz']) rechercher(ls, q);
    expect((performance.now() - t0) / 4).toBeLessThan(50);
  });
  it('fiche rattachée orpheline traitée comme une racine', () => {
    const c = { ...d.client[5]!, parent_id: 'absent' };
    expect(ordonner([c])).toHaveLength(1);
  });
});
