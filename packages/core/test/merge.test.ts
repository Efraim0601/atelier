import { describe, expect, it } from 'vitest';
import { mergeRow, resoudreConflit, stamp, egal, type Row } from '../src/merge';

const r = (o: Partial<Row> & Record<string, unknown>): Row => ({ id: 'x', updated_at: '2026-01-01', version: 1, ...o }) as Row;

describe('stamp', () => {
  it('horodate seulement les champs modifiés', () => {
    const a = stamp(undefined, r({ nom: 'A', notes: null }), 'T1');
    expect(a.version).toBe(1);
    expect(a.field_updated_at).toEqual({ nom: 'T1', notes: 'T1' });
    const b = stamp(a, { ...a, notes: 'x' }, 'T2');
    expect(b.version).toBe(2);
    expect(b.field_updated_at).toEqual({ nom: 'T1', notes: 'T2' });
    expect(b.updated_at).toBe('T2');
    expect(egal({ a: 1 }, { a: 1 })).toBe(true);
  });
});

describe('mergeRow', () => {
  it('sans ligne courante : prend l’entrante', () => {
    expect(mergeRow('client', undefined, r({ nom: 'A' })).row.nom).toBe('A');
  });
  it('dernière écriture gagne au niveau champ', () => {
    const c = r({ nom: 'A', notes: 'n1', telephone: 't1', field_updated_at: { nom: 'T1', notes: 'T3', telephone: 'T1' } });
    const e = r({ nom: 'B', notes: 'n0', telephone: 't1', field_updated_at: { nom: 'T2', notes: 'T2', telephone: 'T4' }, version: 3, updated_at: '2026-02-01' });
    const { row, nouveauxConflits } = mergeRow('client', c, e, null);
    expect(row.nom).toBe('B');
    expect(row.notes).toBe('n1');
    expect(row.field_updated_at).toMatchObject({ nom: 'T2', notes: 'T3', telephone: 'T4' });
    expect(nouveauxConflits).toEqual([]);
    expect(row.version).toBe(4);
    expect(row.updated_at).toBe('2026-02-01');
  });
  it('ignore les champs absents de l’entrante et les champs techniques', () => {
    const c = r({ nom: 'A', notes: 'n' });
    const { row } = mergeRow('client', c, r({ nom: 'A', version: 1 }), null);
    expect(row.notes).toBe('n');
    expect(row.version).toBe(1);
  });
  it('montant modifié des deux côtés : conflit, valeur courante gardée', () => {
    const base = { montant: 'T0' };
    const c = r({ montant: 25000, field_updated_at: { montant: 'T1' } });
    const e = r({ montant: 30000, field_updated_at: { montant: 'T2' } });
    const { row, nouveauxConflits } = mergeRow('paiement', c, e, base);
    expect(row.montant).toBe(25000);
    expect(nouveauxConflits).toEqual([{ champ: 'montant', local: 30000, distant: 25000, detecte_le: 'T2' }]);
    expect(row.conflits).toHaveLength(1);
    // idempotent : rejouer ne duplique pas le conflit
    expect(mergeRow('paiement', row, e, base).row.conflits).toHaveLength(1);
    // détecte_le = le plus récent des deux
    expect(mergeRow('paiement', r({ montant: 1, field_updated_at: { montant: 'T9' } }), e, base).nouveauxConflits[0]!.detecte_le).toBe('T9');
  });
  it('montant modifié d’un seul côté : pas de conflit', () => {
    const base = { prix_total: 'T0' };
    const seulEntrant = mergeRow('commande', r({ prix_total: 1, field_updated_at: { prix_total: 'T0' } }), r({ prix_total: 2, field_updated_at: { prix_total: 'T1' } }), base);
    expect(seulEntrant.row.prix_total).toBe(2);
    const seulCourant = mergeRow('commande', r({ prix_total: 3, field_updated_at: { prix_total: 'T1' } }), r({ prix_total: 1, field_updated_at: { prix_total: 'T0' } }), base);
    expect(seulCourant.row.prix_total).toBe(3);
    expect(seulCourant.nouveauxConflits).toEqual([]);
  });
  it('base inconnue sur un champ protégé : conflit par prudence', () => {
    const { nouveauxConflits } = mergeRow('paiement', r({ statut: 'recu' }), r({ statut: 'echoue' }), {});
    expect(nouveauxConflits[0]!.champ).toBe('statut');
  });
  it('sans base fournie : comportement LWW', () => {
    const { row } = mergeRow('paiement', r({ montant: 1, field_updated_at: { montant: 'T1' } }), r({ montant: 2, field_updated_at: { montant: 'T2' } }));
    expect(row.montant).toBe(2);
  });
  it('valeur égale plus récente : rafraîchit l’horodatage', () => {
    const { row } = mergeRow('client', r({ nom: 'A', field_updated_at: { nom: 'T1' } }), r({ nom: 'A', field_updated_at: { nom: 'T5' } }), null);
    expect(row.field_updated_at!.nom).toBe('T5');
    const { row: r2 } = mergeRow('client', r({ nom: 'A', field_updated_at: { nom: 'T5' } }), r({ nom: 'A', field_updated_at: { nom: 'T1' } }), null);
    expect(r2.field_updated_at!.nom).toBe('T5');
  });
  it('résolution d’un conflit', () => {
    const c = r({ montant: 25000, conflits: [{ champ: 'montant', local: 30000, distant: 25000, detecte_le: 'T' }] });
    const ok = resoudreConflit(c, 'montant', 30000, 'T3');
    expect(ok.montant).toBe(30000);
    expect(ok.conflits).toEqual([]);
    expect(resoudreConflit(r({ montant: 1 }), 'montant', 1, 'T').conflits).toEqual([]);
  });
});
