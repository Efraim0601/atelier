// POST { palier, periode, telephone, moyen, montant } (JWT patron) → paiement de l'abonnement.
import { Serveur } from '../_shared/handlers.ts';
import { adminClient, atelierDuJwt, CORS, json, serverConfig, supabaseStore } from '../_shared/supabase-store.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const admin = adminClient();
  const atelierId = await atelierDuJwt(req, admin);
  if (!atelierId) return json({ error: 'non authentifié' }, 401);
  try {
    const b = await req.json();
    const cfg = serverConfig();
    if (!(b.montant > 0) && cfg.adapter !== 'mock') return json({ error: 'montant du palier non défini' }, 400);
    const serveur = new Serveur(supabaseStore(admin), cfg);
    return json(await serveur.souscrire(atelierId, b));
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
