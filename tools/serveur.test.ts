import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Serveur, type Store } from '../supabase/functions/_shared/handlers';

type Row = Record<string, unknown> & { id: string; atelier_id: string };

function memoire(): Store & { tables: Map<string, Map<string, Row>> } {
  const tables = new Map<string, Map<string, Row>>();
  const t = (n: string) => tables.get(n) ?? tables.set(n, new Map()).get(n)!;
  return {
    tables,
    async get(n, id) {
      return t(n).get(id) ?? null;
    },
    async find(n, where) {
      return [...t(n).values()].filter((r) => Object.entries(where).every(([k, v]) => r[k] === v));
    },
    async put(n, row) {
      t(n).set(row.id, { ...row });
      return row;
    },
  };
}

const A = 'atelier-1';

describe('serveur de paiement (handlers partagés mock / Edge Functions)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function prepare() {
    const store = memoire();
    await store.put('atelier', { id: A, atelier_id: A, nom: 'Atelier Ngono', ville: 'Yaoundé', quartier: null, telephone: '+237677001122', slug_public: 'ngono', palier: 'gratuit' });
    await store.put('client', { id: 'cl', atelier_id: A, nom: 'Abena Clarisse', civilite: 'Mme', telephone: '+237677123456' });
    await store.put('commande', { id: 'c48', atelier_id: A, numero: '2026-048', client_id: 'cl', titre: 'Robe kaba', description: 'Robe kaba', prix_total: 45000, statut_index: 5, etapes: [{ libelle: 'Reçue' }, { libelle: 'Prête' }], deleted_at: null });
    await store.put('paiement', { id: 'p1', atelier_id: A, commande_id: 'c48', montant: 30000, statut: 'recu', deleted_at: null });
    return { store, serveur: new Serveur(store, { adapter: 'mock', publicPayUrl: 'https://pay.test/' }) };
  }

  it('lien de paiement → paiement à distance → solde enregistré une seule fois', async () => {
    const { store, serveur } = await prepare();
    const lien = await serveur.creerLien(A, 'c48');
    expect(lien.montant).toBe(15000);
    expect(String(lien.url)).toMatch(/^https:\/\/pay\.test\/p\/ngono\/2026-048\?t=/);
    expect((await serveur.creerLien(A, 'c48')).id).toBe(lien.id); // réutilisé
    await expect(serveur.creerLien('autre', 'c48')).rejects.toThrow();

    const vue = await serveur.vuePublique('ngono', '2026-048', String(lien.token));
    expect(vue?.commande.solde).toBe(15000);
    expect(vue?.client.nom_court).toBe('Mme Abena');
    expect(await serveur.vuePublique('ngono', '2026-048', 'mauvais')).toBeNull();

    const r = await serveur.payer('ngono', '2026-048', String(lien.token), '+237690000000', 'momo');
    expect(await serveur.statut(String(r.ref))).toEqual({ ref: r.ref, status: 'pending' });
    await vi.advanceTimersByTimeAsync(3100);
    expect(await serveur.statut(String(r.ref))).toEqual({ ref: r.ref, status: 'recu' });

    // Webhook rejoué : idempotent.
    await serveur.reconcilier({ ref: String(r.ref), status: 'recu', montant: 15000 });
    const soldes = [...store.tables.get('paiement')!.values()].filter((p) => p.a_distance);
    expect(soldes).toHaveLength(1);
    expect(soldes[0]).toMatchObject({ type: 'solde', montant: 15000, moyen: 'momo', statut: 'recu' });
    await expect(serveur.payer('ngono', '2026-048', String(lien.token), '+237690000000', 'momo')).rejects.toThrow();
  });

  it('abonnement : le palier ne change qu’à la confirmation', async () => {
    const { store, serveur } = await prepare();
    const r = await serveur.souscrire(A, { palier: 'atelier', periode: 'annuel', telephone: '+237677001122', moyen: 'om', montant: 50000 });
    expect(r.ref).toMatch(/^AB-/);
    expect((await store.get('atelier', A))?.palier).toBe('gratuit');
    await vi.advanceTimersByTimeAsync(3100);
    const at = await store.get('atelier', A);
    expect(at?.palier).toBe('atelier');
    expect(String(at?.date_expiration)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(await serveur.statut(r.ref)).toEqual({ ref: r.ref, status: 'recu' });
    expect(await serveur.reconcilier({ ref: 'inconnue', status: 'recu', montant: 1 })).toBeNull();
  });
});
