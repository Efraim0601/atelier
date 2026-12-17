import type { SupabaseClient } from '@supabase/supabase-js';
import { config } from './config';

let client: SupabaseClient | null = null;

/** Client Supabase chargé à la demande (hors du bundle initial). Clé publishable uniquement. */
export async function getSupabase(): Promise<SupabaseClient> {
  if (client) return client;
  if (!config.supabaseUrl || !config.supabaseKey) throw new Error('Supabase non configuré (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY)');
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(config.supabaseUrl, config.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}
