// Interface unique de paiement (PROMPT §6). Le reste du code ne connaît qu'elle.
// Fichiers autonomes (imports avec extension .ts) : réutilisés tels quels par les
// Edge Functions Deno (copiés dans supabase/functions/_shared/payments au déploiement).

export type MoyenMobile = 'om' | 'momo';
export type AdapterName = 'mock' | 'monetbil' | 'campay' | 'cinetpay';

export interface WebhookResult {
  ref: string;
  status: 'recu' | 'echoue';
  montant: number;
  raw: unknown;
}

export interface PaymentAdapter {
  name: AdapterName;
  createPaymentLink(input: { atelierId: string; commandeId: string; montant: number; telephone?: string; moyen?: MoyenMobile }): Promise<{ url: string; ref: string; expiresAt: string }>;
  /** Demande de confirmation sur le téléphone du client. */
  initiatePush(input: { ref: string; telephone: string; moyen: MoyenMobile; montant?: number }): Promise<{ status: 'pending' }>;
  verifyWebhook(req: Request): Promise<WebhookResult | null>;
  chargeSubscription(input: { atelierId: string; palier: 'atelier' | 'pro'; periode: 'mensuel' | 'annuel'; telephone: string; moyen: MoyenMobile; montant?: number }): Promise<{ ref: string; status: 'pending' }>;
}

export interface AdapterConfig {
  /** URL de base de la page publique, ex. https://pay.atelier.app */
  publicPayUrl: string;
  /** Secret partagé pour signer les webhooks (mock) */
  webhookSecret?: string;
  /** URL du webhook de réconciliation (Edge Function payment-webhook) */
  notifyUrl?: string;
  monetbil?: { serviceKey: string; serviceSecret: string };
  campay?: { username: string; password: string; baseUrl?: string };
  fetch?: typeof fetch;
}

/** Jeton opaque (≥ 24 caractères, alphabet URL-safe). */
export function tokenOpaque(longueur = 32): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(longueur);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** Référence lisible « MP-7F2K91 ». */
export function refLisible(prefix = 'MP'): string {
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `${prefix}-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')}`;
}
