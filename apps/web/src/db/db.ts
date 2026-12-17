import Dexie, { type Table } from 'dexie';
import type { TableName, TablesMap } from '@atelier/core';

export interface OutboxEntry {
  seq?: number;
  table: TableName;
  id: string;
  op: 'upsert' | 'delete';
  payload: unknown;
  version: number;
  queued_at: string;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

/** Médias stockés localement (photos compressées, notes vocales Opus) avant envoi au Storage. */
export interface BlobEntry {
  id: string;
  atelier_id: string;
  table: TableName;
  entity_id: string;
  field: string;
  blob: Blob;
  mime: string;
  uploaded: 0 | 1;
  created_at: string;
}

/** Ligne locale : entité + base de fusion (horodatages connus du serveur). */
export type Local<T> = T & { base_fua?: Record<string, string> | null };

export class AtelierDB extends Dexie {
  atelier!: Table<Local<TablesMap['atelier']>, string>;
  utilisateur!: Table<Local<TablesMap['utilisateur']>, string>;
  client!: Table<Local<TablesMap['client']>, string>;
  jeu_mesures!: Table<Local<TablesMap['jeu_mesures']>, string>;
  commande!: Table<Local<TablesMap['commande']>, string>;
  etapes_atelier!: Table<Local<TablesMap['etapes_atelier']>, string>;
  paiement!: Table<Local<TablesMap['paiement']>, string>;
  depense!: Table<Local<TablesMap['depense']>, string>;
  modele_message!: Table<Local<TablesMap['modele_message']>, string>;
  abonnement!: Table<Local<TablesMap['abonnement']>, string>;
  lien_paiement!: Table<Local<TablesMap['lien_paiement']>, string>;
  outbox!: Table<OutboxEntry, number>;
  meta!: Table<MetaEntry, string>;
  blobs!: Table<BlobEntry, string>;

  constructor(name = 'atelier') {
    super(name);
    const commun = 'id, atelier_id, updated_at';
    this.version(1).stores({
      atelier: `${commun}, slug_public`,
      utilisateur: `${commun}, auth_user_id`,
      client: `${commun}, nom, telephone, parent_id`,
      jeu_mesures: `${commun}, client_id`,
      commande: `${commun}, client_id, numero, date_remise, assigne_a`,
      etapes_atelier: commun,
      paiement: `${commun}, commande_id, date`,
      depense: `${commun}, commande_id`,
      modele_message: `${commun}, type`,
      abonnement: commun,
      lien_paiement: `${commun}, commande_id, token`,
      outbox: '++seq, [table+id], queued_at',
      meta: 'key',
      blobs: 'id, entity_id, uploaded',
    });
  }
}

export let db = new AtelierDB();

/** Tests : ouvre une base isolée. */
export function useDatabase(d: AtelierDB) {
  db = d;
}

export function tableOf<K extends TableName>(name: K): Table<Local<TablesMap[K]>, string> {
  return (db as unknown as Record<string, Table<Local<TablesMap[K]>, string>>)[name]!;
}

export async function getMeta<T>(key: string, def: T): Promise<T> {
  const r = await db.meta.get(key);
  return (r?.value as T) ?? def;
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value });
}
