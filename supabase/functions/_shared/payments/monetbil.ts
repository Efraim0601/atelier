import type { AdapterConfig, PaymentAdapter, WebhookResult, MoyenMobile } from './types.ts';
import { refLisible } from './types.ts';

/**
 * Monetbil (Cameroun : MTN MoMo + Orange Money).
 * Choix documenté dans docs/DECISIONS.md. Points d'API utilisés :
 *  - POST https://api.monetbil.com/widget/v2.1/{service_key}  → payment_url (lien hébergé)
 *  - POST https://api.monetbil.com/payment/v1/placePayment     → push USSD sur le téléphone
 *  - Notification (notify_url) : POST application/x-www-form-urlencoded, signée
 *    md5(service_secret + valeurs triées par clé) dans le champ `sign`.
 * Les détails de signature sont à confirmer avec le compte marchand (docs/TODO-PRODUIT.md).
 */
export class MonetbilAdapter implements PaymentAdapter {
  readonly name = 'monetbil' as const;
  private cfg: AdapterConfig;
  constructor(cfg: AdapterConfig) {
    if (!cfg.monetbil?.serviceKey) throw new Error('MONETBIL_SERVICE_KEY manquant');
    // Sans secret, la signature des notifications serait calculable par n'importe qui.
    if (!cfg.monetbil.serviceSecret) throw new Error('MONETBIL_SERVICE_SECRET manquant');
    this.cfg = cfg;
  }
  private get f() {
    return this.cfg.fetch ?? fetch;
  }

  async createPaymentLink(input: { atelierId: string; commandeId: string; montant: number; telephone?: string; moyen?: MoyenMobile }) {
    const ref = refLisible('MP');
    const body = new URLSearchParams({
      amount: String(input.montant),
      payment_ref: ref,
      item_ref: input.commandeId,
      user: input.atelierId,
      ...(input.telephone ? { phone: input.telephone.replace(/\D/g, '') } : {}),
      ...(this.cfg.notifyUrl ? { notify_url: this.cfg.notifyUrl } : {}),
    });
    const r = await this.f(`https://api.monetbil.com/widget/v2.1/${this.cfg.monetbil!.serviceKey}`, { method: 'POST', body });
    const j = (await r.json()) as { success?: boolean; payment_url?: string };
    if (!j.success || !j.payment_url) throw new Error('Monetbil : création du lien refusée');
    return { url: j.payment_url, ref, expiresAt: new Date(Date.now() + 7 * 86400000).toISOString() };
  }

  async initiatePush(input: { ref: string; telephone: string; moyen: MoyenMobile; montant?: number }) {
    const body = new URLSearchParams({
      service: this.cfg.monetbil!.serviceKey,
      phonenumber: input.telephone.replace(/\D/g, ''),
      amount: String(input.montant ?? 0),
      operator: input.moyen === 'om' ? 'CM_ORANGEMONEY' : 'CM_MTNMOBILEMONEY',
      payment_ref: input.ref,
      ...(this.cfg.notifyUrl ? { notify_url: this.cfg.notifyUrl } : {}),
    });
    const r = await this.f('https://api.monetbil.com/payment/v1/placePayment', { method: 'POST', body });
    if (!r.ok) throw new Error('Monetbil : demande de paiement refusée');
    return { status: 'pending' as const };
  }

  async verifyWebhook(req: Request): Promise<WebhookResult | null> {
    const params = new URLSearchParams(await req.text());
    const sign = params.get('sign');
    params.delete('sign');
    const tri = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v).join('');
    const attendu = await md5Hex(this.cfg.monetbil!.serviceSecret + tri);
    if (!sign || sign !== attendu) return null;
    const ref = params.get('payment_ref');
    if (!ref) return null;
    const ok = params.get('status') === 'success';
    return { ref, status: ok ? 'recu' : 'echoue', montant: Number(params.get('amount')) || 0, raw: Object.fromEntries(params) };
  }

  async chargeSubscription(input: { atelierId: string; palier: 'atelier' | 'pro'; periode: 'mensuel' | 'annuel'; telephone: string; moyen: MoyenMobile; montant?: number }) {
    const ref = refLisible('AB');
    await this.initiatePush({ ref, telephone: input.telephone, moyen: input.moyen, montant: input.montant });
    return { ref, status: 'pending' as const };
  }
}

/** MD5 minimal (WebCrypto ne le fournit pas) — utilisé seulement pour la signature Monetbil. */
export async function md5Hex(s: string): Promise<string> {
  const msg = new TextEncoder().encode(s);
  const K = new Uint32Array(64).map((_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const len = ((msg.length + 8) >>> 6) + 1;
  const words = new Uint32Array(len * 16);
  msg.forEach((b, i) => (words[i >> 2]! |= b << ((i % 4) * 8)));
  words[msg.length >> 2]! |= 0x80 << ((msg.length % 4) * 8);
  words[len * 16 - 2] = (msg.length * 8) >>> 0;
  words[len * 16 - 1] = Math.floor((msg.length * 8) / 2 ** 32);
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let o = 0; o < words.length; o += 16) {
    let [A, B, C, D] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) [F, g] = [(B & C) | (~B & D), i];
      else if (i < 32) [F, g] = [(D & B) | (~D & C), (5 * i + 1) % 16];
      else if (i < 48) [F, g] = [B ^ C ^ D, (3 * i + 5) % 16];
      else [F, g] = [C ^ (B | ~D), (7 * i) % 16];
      F = (F + A + K[i]! + words[o + g]!) >>> 0;
      A = D;
      D = C;
      C = B;
      const sh = S[(i >> 4) * 4 + (i % 4)]!;
      B = (B + ((F << sh) | (F >>> (32 - sh)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }
  return [a0, b0, c0, d0].map((v) => Array.from({ length: 4 }, (_, i) => ((v >>> (i * 8)) & 255).toString(16).padStart(2, '0')).join('')).join('');
}
