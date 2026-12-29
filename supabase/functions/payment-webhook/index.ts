// Webhook de l'agrégateur (signature vérifiée par l'adaptateur) → réconciliation idempotente.
import { Serveur } from '../_shared/handlers.ts';
import { adminClient, json, serverConfig, supabaseStore } from '../_shared/supabase-store.ts';

Deno.serve(async (req) => {
  const cfg = serverConfig();
  // Simulateur sans secret : une notification externe serait falsifiable, on la refuse.
  if (!cfg.adapter || (cfg.adapter === 'mock' && !cfg.webhookSecret)) return json({ ok: false }, 401);
  const serveur = new Serveur(supabaseStore(adminClient()), cfg);
  const r = await serveur.webhook(req);
  return json(r, r.ok ? 200 : 401);
});
