// Appels serveur nécessitant le réseau (lien de paiement, abonnement).
// Mock : tools/mock-server · Supabase : Edge Functions du même nom.
import { config } from './config';
import { getSupabase } from './supabase';

async function appel<T>(chemin: string, fonction: string, body: Record<string, unknown>, atelierId: string): Promise<T> {
  if (config.syncMode === 'supabase') {
    const sb = await getSupabase();
    const { data, error } = await sb.functions.invoke(fonction, { body });
    if (error) throw error;
    return data as T;
  }
  const r = await fetch(`${config.mockUrl}${chemin}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-atelier-id': atelierId },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => ({ error: r.statusText }))).error ?? 'erreur');
  return (await r.json()) as T;
}

export function creerLienPaiement(atelierId: string, commandeId: string) {
  return appel<{ id: string; url: string; montant: number; token: string }>('/payment-link', 'payment-link', { commande_id: commandeId }, atelierId);
}

export function souscrire(atelierId: string, input: { palier: 'atelier' | 'pro'; periode: 'mensuel' | 'annuel'; telephone: string; moyen: 'om' | 'momo'; montant: number }) {
  return appel<{ ref: string; status: 'pending' }>('/subscription/charge', 'subscription-charge', input, atelierId);
}
