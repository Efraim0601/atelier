export * from './types.ts';
export { MockAdapter } from './mock.ts';
export type { MockEvent } from './mock.ts';
export { MonetbilAdapter, md5Hex } from './monetbil.ts';
import type { AdapterConfig, AdapterName, PaymentAdapter } from './types.ts';
import { MockAdapter, type MockEvent } from './mock.ts';
import { MonetbilAdapter } from './monetbil.ts';

/**
 * Seul point de choix de l'agrégateur : la variable PAYMENT_ADAPTER.
 * Changer d'agrégateur = changer cette variable (et fournir ses clés).
 */
export function createPaymentAdapter(name: string | undefined, cfg: AdapterConfig, onMockConfirm?: (e: MockEvent) => void | Promise<void>): PaymentAdapter {
  const n = (name ?? 'mock') as AdapterName;
  switch (n) {
    case 'monetbil':
      return new MonetbilAdapter(cfg);
    case 'mock':
      return new MockAdapter(cfg, onMockConfirm);
    default:
      throw new Error(`PAYMENT_ADAPTER inconnu ou non implémenté : ${n}`);
  }
}
