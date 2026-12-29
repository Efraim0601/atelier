// Appels serveur nécessitant le réseau (lien de paiement, abonnement).
// Mock : tools/mock-server · Supabase : Edge Functions du même nom.
import { config } from './config';
import { getSupabase } from './supabase';

async function appel<T>(chemin: string, fonction: string, body: Record<string, unknown>, atelierId: string): Promise<T> {
  if (config.syncMode === 'supabase') {
    const sb = await getSupabase();
    const { data, error } = await sb.functions.invoke(fonction, { body });
    if (error) {
      // FunctionsHttpError : la réponse JSON { error } du serveur est dans `context`.
      const rep = (error as { context?: unknown }).context;
      const detail = rep instanceof Response ? ((await rep.json().catch(() => null)) as { error?: string } | null) : null;
      throw new Error(detail?.error ?? error.message);
    }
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

/** Message à afficher quand le lien de paiement n'a pas pu être créé. */
export function erreurPaiement(e: unknown): string {
  return e instanceof Error && e.message.includes('non activé') ? 'Le paiement en ligne n’est pas encore activé. Encaissez en espèces ou par Mobile Money.' : 'Impossible de créer le lien pour l’instant. Réessayez dans un moment.';
}

export function creerLienPaiement(atelierId: string, commandeId: string) {
  return appel<{ id: string; url: string; montant: number; token: string }>('/payment-link', 'payment-link', { commande_id: commandeId }, atelierId);
}

export function souscrire(atelierId: string, input: { palier: 'atelier' | 'pro'; periode: 'mensuel' | 'annuel'; telephone: string; moyen: 'om' | 'momo'; montant: number }) {
  return appel<{ ref: string; status: 'pending' }>('/subscription/charge', 'subscription-charge', input, atelierId);
}
