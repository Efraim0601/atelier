// GET ?slug=&numero=&t= (public, sans compte) → vue restreinte de la commande pour la page de paiement.
import { Serveur } from '../_shared/handlers.ts';
import { adminClient, CORS, json, serverConfig, supabaseStore } from '../_shared/supabase-store.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const u = new URL(req.url);
  const serveur = new Serveur(supabaseStore(adminClient()), serverConfig());
  const v = await serveur.vuePublique(u.searchParams.get('slug') ?? '', u.searchParams.get('numero') ?? '', u.searchParams.get('t') ?? '');
  return v ? json(v) : json({ error: 'introuvable' }, 404);
});
