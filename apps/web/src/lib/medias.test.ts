import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import type { Commande } from '@atelier/core';
import { db } from '../db/db';
import { nouvelle, write } from '../db/repo';
import { publierReference } from './medias';

it('après envoi, la commande référence le fichier du serveur et repart en synchro', async () => {
  const c = nouvelle('a', { numero: '2026-001', photo_modele_url: 'local:m1', photo_tissu_url: 'local:t1' }) as unknown as Commande;
  await write('commande', c);
  await db.outbox.clear();
  await publierReference({ id: 'm1', table: 'commande', field: 'photo_modele_url' }, 'storage:photos/a/b/m1');
  const maj = (await db.commande.get(c.id))!;
  expect([maj.photo_modele_url, maj.photo_tissu_url]).toEqual(['storage:photos/a/b/m1', 'local:t1']);
  expect(await db.outbox.count()).toBe(1);
});
