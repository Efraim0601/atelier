import { describe, expect, it } from 'vitest';
import { mesureValide, palierEffectif } from '../src';

describe('palierEffectif', () => {
  it('revient au Gratuit après l’échéance, dernier jour inclus', () => {
    const a = { palier: 'pro' as const, date_expiration: '2026-12-29' };
    expect(palierEffectif(a, '2026-12-29')).toBe('pro');
    expect(palierEffectif(a, '2026-12-30')).toBe('gratuit');
    expect(palierEffectif({ palier: 'atelier', date_expiration: null }, '2026-12-30')).toBe('atelier');
    expect(palierEffectif({ palier: 'gratuit', date_expiration: null }, '2026-12-30')).toBe('gratuit');
    expect(palierEffectif(undefined, '2026-12-30')).toBe('gratuit');
  });
});

describe('mesureValide', () => {
  it('accepte le vide et 1 à 300 cm', () => {
    expect([null, 92.5, 300].every(mesureValide)).toBe(true);
    expect([0, 301, 99999].some(mesureValide)).toBe(false);
  });
});
