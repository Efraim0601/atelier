import 'fake-indexeddb/auto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { AtelierDB, useDatabase, db } from '../db/db';
import { write, nouvelle } from '../db/repo';
import { SyncEngine } from './engine';
import { HttpTransport } from './transport';
import { creerMockServeur } from '../../../../tools/mock-server';
import type { Client, Paiement } from '@atelier/core';

const ATELIER = '00000000-0000-4000-8000-000000000001';
let base = '';
const mock = creerMockServeur();

beforeAll(async () => {
  await new Promise<void>((r) => mock.http.listen(0, r));
  base = `http://127.0.0.1:${(mock.http.address() as AddressInfo).port}`;
});
afterAll(() => mock.http.close());

let n = 0;
function appareil() {
  const d = new AtelierDB(`test-${n++}`);
  const engine = new SyncEngine(new HttpTransport(base, () => ATELIER));
  return { d, engine };
}

async function dump() {
  return ((await (await fetch(`${base}/__dump`)).json()) as { tables: Record<string, Record<string, unknown>[]> }).tables;
}

beforeEach(async () => {
  await fetch(`${base}/__reset`, { method: 'POST' });
});

function client(nom: string): Client {
  return nouvelle(ATELIER, { nom, civilite: 'Mme', telephone: '+237677123456', genre: 'F' as const, notes: null, couleur_avatar: '#155E4A', parent_id: null });
}

describe('SyncEngine', () => {
  it('pousse l’outbox, purge après accusé, sans doublon', async () => {
    const a = appareil();
    useDatabase(a.d);
    const c = client('Abena Clarisse');
    await write('client', c);
    await write('client', { ...c, notes: 'cliente fidèle' });
    expect(await db.outbox.count()).toBe(2);
    await a.engine.synchroniser();
    expect(await db.outbox.count()).toBe(0);
    const t = await dump();
    expect(t.client).toHaveLength(1);
    expect(t.client![0]!.notes).toBe('cliente fidèle');
    // re-synchroniser ne crée rien de plus
    await a.engine.synchroniser();
    expect((await dump()).client).toHaveLength(1);
  });

  it('tire les changements d’un autre appareil et fusionne au niveau champ', async () => {
    const a = appareil();
    const b = appareil();
    useDatabase(a.d);
    const c = client('Fotso Patrick');
    await write('client', c);
    await a.engine.synchroniser();
    useDatabase(b.d);
    await b.engine.synchroniser();
    const cb = (await db.client.get(c.id))!;
    expect(cb.nom).toBe('Fotso Patrick');
    // A modifie les notes, B modifie le téléphone : les deux survivent
    useDatabase(a.d);
    await write('client', { ...(await db.client.get(c.id))!, notes: 'costume lin' });
    useDatabase(b.d);
    await write('client', { ...(await db.client.get(c.id))!, telephone: '+237655432109' });
    useDatabase(a.d);
    await a.engine.synchroniser();
    useDatabase(b.d);
    await b.engine.synchroniser();
    useDatabase(a.d);
    await a.engine.synchroniser();
    const fin = (await dump()).client![0]!;
    expect(fin.notes).toBe('costume lin');
    expect(fin.telephone).toBe('+237655432109');
    expect((await db.client.get(c.id))!.telephone).toBe('+237655432109');
  });

  it('conflit sur un montant : marqueur, jamais d’écrasement', async () => {
    const a = appareil();
    const b = appareil();
    useDatabase(a.d);
    const p: Paiement = nouvelle(ATELIER, {
      commande_id: 'c1',
      type: 'acompte' as const,
      montant: 20000,
      moyen: 'especes' as const,
      statut: 'recu' as const,
      ref_transaction: null,
      date: '2026-12-02',
      a_distance: false,
    });
    await write('paiement', p);
    await a.engine.synchroniser();
    useDatabase(b.d);
    await b.engine.synchroniser();
    // hors ligne des deux côtés : montants différents
    useDatabase(a.d);
    await write('paiement', { ...(await db.paiement.get(p.id))!, montant: 25000 });
    useDatabase(b.d);
    await write('paiement', { ...(await db.paiement.get(p.id))!, montant: 30000 });
    useDatabase(a.d);
    await a.engine.synchroniser();
    useDatabase(b.d);
    await b.engine.synchroniser();
    const srv = (await dump()).paiement![0]! as unknown as Paiement;
    expect(srv.montant).toBe(25000); // la première valeur reçue n'est pas écrasée
    expect(srv.conflits?.[0]).toMatchObject({ champ: 'montant' });
    const vals = [srv.conflits![0]!.local, srv.conflits![0]!.distant].sort();
    expect(vals).toEqual([25000, 30000]);
    useDatabase(a.d);
    await a.engine.synchroniser();
    expect((await db.paiement.get(p.id))!.conflits).toHaveLength(1);
  });

  it('hors ligne : rien n’est perdu, tout part au retour du réseau', async () => {
    const d = new AtelierDB('offline');
    useDatabase(d);
    let enLigne = false;
    const t = new HttpTransport(base, () => ATELIER);
    const engine = new SyncEngine({
      push: (i) => (enLigne ? t.push(i) : Promise.reject(new Error('offline'))),
      pull: (a, b, c) => (enLigne ? t.pull(a, b, c) : Promise.reject(new Error('offline'))),
    });
    for (let i = 0; i < 120; i++) await write('client', client(`Client ${i}`));
    await engine.synchroniser();
    expect(engine.etat.erreur).toBe('offline');
    expect(await db.outbox.count()).toBe(120);
    enLigne = true;
    await engine.synchroniser();
    expect(await db.outbox.count()).toBe(0);
    expect((await dump()).client).toHaveLength(120);
  });

  it('une synchro finie après la coupure réseau ne remet pas « en ligne »', async () => {
    useDatabase(new AtelierDB('coupure'));
    const t = new HttpTransport(base, () => ATELIER);
    let engine!: SyncEngine;
    engine = new SyncEngine({
      push: async (i) => {
        const r = await t.push(i);
        // the `offline` event arrives while the request is in flight
        vi.stubGlobal('navigator', { onLine: false });
        (engine as unknown as { surHorsLigne: () => void }).surHorsLigne();
        return r;
      },
      pull: (a, b, c) => t.pull(a, b, c),
    });
    try {
      await write('client', client('Abena'));
      await engine.synchroniser();
      expect(engine.etat.erreur).toBeNull();
      expect(engine.etat.enLigne).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
