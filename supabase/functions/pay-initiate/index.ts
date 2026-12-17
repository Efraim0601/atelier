// Page publique : POST { slug, numero, t, telephone, moyen } → push USSD ; GET /status?ref= → statut.
import { Serveur } from '../_shared/handlers.ts';
import { adminClient, CORS, json, serverConfig, supabaseStore } from '../_shared/supabase-store.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const serveur = new Serveur(supabaseStore(adminClient()), serverConfig());
  const u = new URL(req.url);
  try {
    if (req.method === 'GET' && u.pathname.endsWith('/status')) {
      return json((await serveur.statut(u.searchParams.get('ref') ?? '')) ?? { status: 'inconnu' });
    }
    const b = (await req.json()) as { slug: string; numero: string; t: string; telephone: string; moyen: 'om' | 'momo' };
    return json(await serveur.payer(b.slug, b.numero, b.t, b.telephone, b.moyen));
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
