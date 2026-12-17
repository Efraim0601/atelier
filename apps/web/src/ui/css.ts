import type { CSSProperties } from 'react';

const cache = new Map<string, CSSProperties>();

/**
 * Convertit une chaîne de style inline du prototype en objet React, pour recopier
 * les styles des fichiers .dc.html tels quels (valeurs exactes, sans approximation).
 */
export function css(s: string): CSSProperties {
  const hit = cache.get(s);
  if (hit) return hit;
  const o: Record<string, string> = {};
  for (const decl of s.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const k = decl.slice(0, i).trim();
    const v = decl.slice(i + 1).trim();
    if (!k) continue;
    const key = k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    o[key] = v;
  }
  cache.set(s, o as CSSProperties);
  return o as CSSProperties;
}
