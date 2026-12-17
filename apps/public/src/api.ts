// Accès serveur de la page publique : vue restreinte, paiement, statut.
// mock : tools/mock-server · supabase : Edge Functions public-order / pay-initiate.
export interface VuePublique {
  atelier: { nom: string; ville: string; quartier: string | null; telephone: string | null };
  commande: { numero: string; titre: string; description: string; statut_index: number; etapes: string[]; prix_total: number; deja_paye: number; solde: number };
  client: { nom_court: string; telephone: string | null };
  lien: { statut: 'actif' | 'paye' | 'expire'; expire_le: string };
  dernier_paiement: { montant: number; moyen: string; ref: string } | null;
}

const env = import.meta.env;
const mode = (env.VITE_API_MODE ?? env.VITE_SYNC_MODE ?? 'mock') as string;
const mockUrl = (env.VITE_MOCK_URL as string | undefined) ?? 'http://localhost:8787';
const fnUrl = `${(env.VITE_SUPABASE_URL as string | undefined) ?? ''}/functions/v1`;
const cle = (env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? '';

async function appel<T>(chemin: string, init?: RequestInit): Promise<T> {
  const url = mode === 'supabase' ? `${fnUrl}${chemin}` : `${mockUrl}${chemin}`;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (mode === 'supabase') headers.apikey = cle;
  const r = await fetch(url, { ...init, headers });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(data.error ?? 'erreur');
  return data;
}

export function chargerVue(slug: string, numero: string, t: string) {
  const q = `slug=${encodeURIComponent(slug)}&numero=${encodeURIComponent(numero)}&t=${encodeURIComponent(t)}`;
  return mode === 'supabase' ? appel<VuePublique>(`/public-order?${q}`) : appel<VuePublique>(`/public/${encodeURIComponent(slug)}/${encodeURIComponent(numero)}?t=${encodeURIComponent(t)}`);
}

export function payer(body: { slug: string; numero: string; t: string; telephone: string; moyen: 'om' | 'momo' }) {
  return appel<{ ref: string; status: 'pending' }>(mode === 'supabase' ? '/pay-initiate' : '/public/pay', { method: 'POST', body: JSON.stringify(body) });
}

export function statut(ref: string) {
  return appel<{ ref: string; status: 'pending' | 'recu' | 'echoue' | 'inconnu' }>(`${mode === 'supabase' ? '/pay-initiate/status' : '/public/status'}?ref=${encodeURIComponent(ref)}`);
}
