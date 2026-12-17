import type { SupabaseClient } from '@supabase/supabase-js';
import type { Row, TableName } from '@atelier/core';
import type { PullResult, PushItem, SyncTransport } from './transport';

/**
 * Transport Supabase : push via la RPC `sync_push` (fusion champ par champ et garde-fous
 * sur les montants côté Postgres, voir supabase/migrations), pull différentiel sur `synced_at`.
 * Les politiques RLS limitent chaque requête à l'atelier du JWT.
 */
export class SupabaseTransport implements SyncTransport {
  constructor(private sb: SupabaseClient) {}

  /** Realtime : écritures serveur (webhook de paiement, abonnement) → synchro immédiate. RLS filtre par atelier. */
  ecouter(changement: () => void) {
    const ch = this.sb.channel('atelier-serveur');
    for (const table of ['paiement', 'lien_paiement', 'abonnement', 'atelier']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => changement());
    }
    ch.subscribe();
    return () => void this.sb.removeChannel(ch);
  }

  async push(items: PushItem[]): Promise<Row[]> {
    const { data, error } = await this.sb.rpc('sync_push', { items });
    if (error) throw error;
    return (data as Row[]) ?? [];
  }

  async pull(table: TableName, since: string | null, limit: number): Promise<PullResult> {
    let q = this.sb.from(table).select('*').order('synced_at', { ascending: true }).limit(limit);
    if (since) q = q.gt('synced_at', since);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    const last = rows[rows.length - 1] as (Row & { synced_at?: string }) | undefined;
    return { rows, cursor: last?.synced_at ?? since };
  }
}
