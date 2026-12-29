// POST { palier, periode, telephone, moyen } (JWT patron) → paiement de l'abonnement.
// Le montant vient du serveur (secrets PRIX_ATELIER / PRIX_PRO, en F par mois), jamais de l'app.
import { Serveur } from '../_shared/handlers.ts';
import { adminClient, atelierDuPatron, CORS, json, serverConfig, supabaseStore } from '../_shared/supabase-store.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const admin = adminClient();
  const atelierId = await atelierDuPatron(req, admin);
  if (!atelierId) return json({ error: 'réservé au patron connecté' }, 401);
  try {
    const b = await req.json();
    const cfg = serverConfig();
    if (!['atelier', 'pro'].includes(b.palier) || !['mensuel', 'annuel'].includes(b.periode)) return json({ error: 'palier inconnu' }, 400);
    const mensuel = Number(Deno.env.get(b.palier === 'pro' ? 'PRIX_PRO' : 'PRIX_ATELIER')) || 0;
    if (!(mensuel > 0) && cfg.adapter !== 'mock') return json({ error: 'montant du palier non défini' }, 400);
    const montant = b.periode === 'annuel' ? mensuel * 10 : mensuel;
    const serveur = new Serveur(supabaseStore(admin), cfg);
    return json(await serveur.souscrire(atelierId, { palier: b.palier, periode: b.periode, telephone: b.telephone, moyen: b.moyen, montant }));
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
