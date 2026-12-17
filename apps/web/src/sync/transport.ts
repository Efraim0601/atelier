import type { Row, TableName } from '@atelier/core';

export interface PushItem {
  table: TableName;
  row: Row;
  /** Horodatages par champ connus lors de la dernière synchro (base de la fusion trois voies). */
  base_fua: Record<string, string> | null;
}

export interface PullResult {
  rows: Row[];
  /** Curseur serveur (synced_at) à mémoriser pour le prochain pull. */
  cursor: string | null;
}

/** Transport de synchro : Supabase en production, serveur mock en dev/test. */
export interface SyncTransport {
  push(items: PushItem[]): Promise<Row[]>;
  pull(table: TableName, since: string | null, limit: number): Promise<PullResult>;
  /** Temps réel facultatif : appelle `changement` quand le serveur écrit (paiement reçu…). */
  ecouter?(changement: () => void): () => void;
}

/** Transport HTTP vers le serveur mock (tools/mock-server) — même contrat que la RPC Supabase. */
export class HttpTransport implements SyncTransport {
  constructor(
    private baseUrl: string,
    private atelierId: () => string | null,
  ) {}

  /** Serveur mock : flux SSE /events (équivalent du Realtime Supabase). */
  ecouter(changement: () => void) {
    if (typeof EventSource === 'undefined') return () => undefined;
    const es = new EventSource(`${this.baseUrl}/events?atelier=${encodeURIComponent(this.atelierId() ?? '')}`);
    es.onmessage = () => changement();
    return () => es.close();
  }

  async push(items: PushItem[]): Promise<Row[]> {
    const r = await fetch(`${this.baseUrl}/sync/push`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-atelier-id': this.atelierId() ?? '' },
      body: JSON.stringify({ items }),
    });
    if (!r.ok) throw new Error(`push ${r.status}`);
    return ((await r.json()) as { rows: Row[] }).rows;
  }

  async pull(table: TableName, since: string | null, limit: number): Promise<PullResult> {
    const q = new URLSearchParams({ table, limit: String(limit) });
    if (since) q.set('since', since);
    const r = await fetch(`${this.baseUrl}/sync/pull?${q}`, { headers: { 'x-atelier-id': this.atelierId() ?? '' } });
    if (!r.ok) throw new Error(`pull ${r.status}`);
    return (await r.json()) as PullResult;
  }
}
