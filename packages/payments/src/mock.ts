import type { AdapterConfig, PaymentAdapter, WebhookResult, MoyenMobile } from './types.ts';
import { refLisible, tokenOpaque } from './types.ts';

export interface MockEvent {
  ref: string;
  montant: number;
  moyen: MoyenMobile;
  telephone: string;
}

/**
 * Adaptateur de démonstration et de test : chaque demande est confirmée
 * automatiquement après `delaiMs` (3 s par défaut) en appelant `onConfirm`
 * (l'équivalent d'un webhook de l'agrégateur).
 */
export class MockAdapter implements PaymentAdapter {
  readonly name = 'mock' as const;
  private montants = new Map<string, number>();
  private cfg: AdapterConfig;
  private onConfirm?: (e: MockEvent) => void | Promise<void>;
  private delaiMs: number;

  constructor(cfg: AdapterConfig, onConfirm?: (e: MockEvent) => void | Promise<void>, delaiMs = 3000) {
    this.cfg = cfg;
    this.onConfirm = onConfirm;
    this.delaiMs = delaiMs;
  }

  async createPaymentLink(input: { atelierId: string; commandeId: string; montant: number }) {
    const ref = refLisible('MP');
    this.montants.set(ref, input.montant);
    const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
    return { url: `${this.cfg.publicPayUrl}?t=${tokenOpaque()}`, ref, expiresAt };
  }

  async initiatePush(input: { ref: string; telephone: string; moyen: MoyenMobile; montant?: number }) {
    const montant = input.montant ?? this.montants.get(input.ref) ?? 0;
    setTimeout(() => {
      void this.onConfirm?.({ ref: input.ref, montant, moyen: input.moyen, telephone: input.telephone });
    }, this.delaiMs);
    return { status: 'pending' as const };
  }

  async verifyWebhook(req: Request): Promise<WebhookResult | null> {
    if (this.cfg.webhookSecret && req.headers.get('x-mock-signature') !== this.cfg.webhookSecret) return null;
    const body = (await req.json()) as { ref?: string; status?: string; montant?: number };
    if (!body.ref) return null;
    return { ref: body.ref, status: body.status === 'echoue' ? 'echoue' : 'recu', montant: Number(body.montant) || 0, raw: body };
  }

  async chargeSubscription(input: { atelierId: string; palier: 'atelier' | 'pro'; periode: 'mensuel' | 'annuel'; telephone: string; moyen: MoyenMobile; montant?: number }) {
    const ref = refLisible('AB');
    await this.initiatePush({ ref, telephone: input.telephone, moyen: input.moyen, montant: input.montant ?? 0 });
    return { ref, status: 'pending' as const };
  }
}
