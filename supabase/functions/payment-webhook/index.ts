// Webhook de l'agrégateur (signature vérifiée par l'adaptateur) → réconciliation idempotente.
import { Serveur } from '../_shared/handlers.ts';
import { adminClient, json, serverConfig, supabaseStore } from '../_shared/supabase-store.ts';

Deno.serve(async (req) => {
  const serveur = new Serveur(supabaseStore(adminClient()), serverConfig());
  const r = await serveur.webhook(req);
  return json(r, r.ok ? 200 : 401);
});
