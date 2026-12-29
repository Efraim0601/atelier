// POST { commande_id } (JWT atelier) → lien de paiement du solde (créé ou réutilisé).
import { Serveur } from '../_shared/handlers.ts';
import { adminClient, atelierDuPatron, CORS, json, serverConfig, supabaseStore } from '../_shared/supabase-store.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const admin = adminClient();
  const atelierId = await atelierDuPatron(req, admin);
  if (!atelierId) return json({ error: 'réservé au patron connecté' }, 401);
  try {
    const { commande_id } = (await req.json()) as { commande_id: string };
    const serveur = new Serveur(supabaseStore(admin), serverConfig());
    return json(await serveur.creerLien(atelierId, commande_id));
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
