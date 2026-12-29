import type { LienPaiement } from '@atelier/core';
import { config } from './config';

/**
 * Lien de paiement à envoyer au client : même chemin et même jeton que l'URL créée par le serveur,
 * sur le site où la page publique est réellement déployée (aucun secret PUBLIC_PAY_URL à poser).
 */
export function lienPublic(url: string, base = config.publicPayUrl, origine = globalThis.location?.origin): string {
  const site = base === 'auto' ? origine : base;
  if (!site) return url;
  const u = new URL(url);
  // Page hébergée par l'agrégateur (hors /p/…) : ne pas toucher.
  if (!u.pathname.startsWith('/p/')) return url;
  return site.replace(/\/$/, '') + u.pathname + u.search;
}

/** Lien encore utilisable d'une commande : actif, non supprimé et non expiré (le plus récent d'abord). */
export function lienValide(liens: LienPaiement[], commandeId: string, maintenant: string): LienPaiement | null {
  return liens.filter((l) => l.commande_id === commandeId && l.statut === 'actif' && !l.deleted_at && l.expire_le > maintenant).sort((a, b) => b.expire_le.localeCompare(a.expire_le))[0] ?? null;
}
