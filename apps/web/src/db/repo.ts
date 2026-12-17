import { stamp, type Row, type TableName, type TablesMap } from '@atelier/core';
import { db, tableOf } from './db';

/** Horloge injectable (tests, horloge simulée). */
export const horloge = {
  now: () => new Date(),
};

export function nowISO() {
  return horloge.now().toISOString();
}

export function uuid(): string {
  return crypto.randomUUID();
}

type Listener = () => void;
const listeners = new Set<Listener>();
/** Notifié après chaque écriture locale (le SyncEngine s'y abonne). */
export function onWrite(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * Unique point d'écriture : Dexie + outbox dans la même transaction.
 * L'UI (useLiveQuery) se met à jour immédiatement ; la synchro suit en arrière-plan.
 */
export async function write<K extends TableName>(table: K, entity: TablesMap[K]): Promise<TablesMap[K]> {
  const t = tableOf(table);
  const maintenant = nowISO();
  const { base_fua: _ignore, ...propre } = entity as TablesMap[K] & { base_fua?: unknown };
  entity = propre as TablesMap[K];
  let saved!: TablesMap[K];
  await db.transaction('rw', t, db.outbox, async () => {
    const avant = (await t.get(entity.id)) as (TablesMap[K] & Row & { base_fua?: Record<string, string> | null }) | undefined;
    const base = avant ? { ...entity, created_at: avant.created_at } : entity;
    const apres = stamp(avant as Row | undefined, base as unknown as Row, maintenant) as unknown as TablesMap[K];
    const local = { ...apres, base_fua: avant?.base_fua ?? null };
    await t.put(local as never);
    await db.outbox.add({ table, id: entity.id, op: 'upsert', payload: apres, version: apres.version, queued_at: maintenant });
    saved = apres;
  });
  listeners.forEach((l) => l());
  return saved;
}

/** Suppression logique (deleted_at), synchronisée comme une écriture. */
export async function remove<K extends TableName>(table: K, id: string) {
  const r = await tableOf(table).get(id);
  if (!r) return;
  await write(table, { ...(r as TablesMap[K]), deleted_at: nowISO() });
}

/** Squelette d'une nouvelle entité. */
export interface ChampsBase {
  id: string;
  atelier_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export function nouvelle<T extends object>(atelierId: string, champs: T): T & ChampsBase {
  const n = nowISO();
  return { id: uuid(), atelier_id: atelierId, created_at: n, updated_at: n, deleted_at: null, version: 0, ...champs } as never;
}

export async function pendingCount(): Promise<number> {
  return db.outbox.count();
}
