// Store des Edge Functions : écritures serveur avec la clé secrète (contourne la RLS,
// uniquement côté serveur). Même contrat que le Store du serveur mock (tools/mock-server.ts).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { Store, ServerConfig } from './handlers.ts';

type Row = Record<string, unknown> & { id: string; atelier_id: string };

export function adminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')!;
  // Nouvelle clé secrète (sb_secret_…) posée par `npm run db:push` sous SB_SECRET_KEY.
  const cle = Deno.env.get('SB_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  return createClient(url, cle, { auth: { persistSession: false } });
}

export function supabaseStore(sb: SupabaseClient): Store {
  return {
    async get(table, id) {
      const { data, error } = await sb.from(table).select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      return (data as Row) ?? null;
    },
    async find(table, where) {
      let q = sb.from(table).select('*');
      for (const [k, v] of Object.entries(where)) q = v === null ? q.is(k, null) : q.eq(k, v as string);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Row[];
    },
    async put(table, row) {
      const avant = await this.get(table, row.id);
      const n = new Date().toISOString();
      const fua: Record<string, string> = { ...((avant?.field_updated_at as Record<string, string>) ?? {}) };
      for (const k of Object.keys(row)) if (!avant || JSON.stringify(avant[k]) !== JSON.stringify(row[k])) fua[k] = n;
      const { synced_at: _s, ...sans } = row as Row & { synced_at?: string };
      const r = { ...sans, updated_at: n, version: Number(avant?.version ?? 0) + 1, field_updated_at: fua };
      const { data, error } = await sb.from(table).upsert(r).select('*').single();
      if (error) throw error;
      return data as Row;
    },
  };
}

export function serverConfig(): ServerConfig {
  return {
    // Absent : aucun paiement (jamais de confirmation simulée par défaut en production).
    adapter: Deno.env.get('PAYMENT_ADAPTER') ?? '',
    publicPayUrl: Deno.env.get('PUBLIC_PAY_URL') ?? 'http://localhost:5174',
    webhookSecret: Deno.env.get('PAYMENT_WEBHOOK_SECRET') ?? undefined,
    notifyUrl: `${Deno.env.get('SUPABASE_URL')}/functions/v1/payment-webhook`,
    monetbil: Deno.env.get('MONETBIL_SERVICE_KEY')
      ? { serviceKey: Deno.env.get('MONETBIL_SERVICE_KEY')!, serviceSecret: Deno.env.get('MONETBIL_SERVICE_SECRET') ?? '' }
      : undefined,
  };
}

export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
}

/** Atelier du patron authentifié (JWT de la requête), ou null (anonyme ou simple membre). */
export async function atelierDuPatron(req: Request, admin: SupabaseClient): Promise<string | null> {
  const jwt = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data } = await admin.auth.getUser(jwt);
  if (!data.user) return null;
  const { data: u } = await admin.from('utilisateur').select('atelier_id, role').eq('auth_user_id', data.user.id).is('deleted_at', null).maybeSingle();
  return u?.role === 'patron' ? (u.atelier_id as string) : null;
}
