import { describe, expect, it } from 'vitest';
import type { LienPaiement } from '@atelier/core';
import { lienPublic, lienValide } from './lien';

const url = 'http://localhost:5174/p/ngono/2026-048?t=abc';

describe('lienPublic', () => {
  it('« auto » : même site que l’app', () => {
    expect(lienPublic(url, 'auto', 'https://atelier.example')).toBe('https://atelier.example/p/ngono/2026-048?t=abc');
  });
  it('site de paiement séparé', () => {
    expect(lienPublic(url, 'https://pay.example/', 'https://atelier.example')).toBe('https://pay.example/p/ngono/2026-048?t=abc');
  });
  it('sans réglage ou page d’un agrégateur : inchangé', () => {
    expect(lienPublic(url, undefined, 'https://atelier.example')).toBe(url);
    expect(lienPublic('https://agregateur.example/pay/1', 'auto', 'https://atelier.example')).toBe('https://agregateur.example/pay/1');
  });
});

describe('lienValide', () => {
  const l = (id: string, x: Partial<LienPaiement>) => ({ id, commande_id: 'c', statut: 'actif', deleted_at: null, expire_le: '2026-12-31T00:00:00Z', ...x }) as LienPaiement;
  it('ignore un lien expiré, payé, supprimé ou d’une autre commande', () => {
    const n = '2026-12-29T00:00:00Z';
    expect(lienValide([l('1', { expire_le: '2026-12-01T00:00:00Z' }), l('2', { statut: 'paye' }), l('3', { deleted_at: n }), l('4', { commande_id: 'x' })], 'c', n)).toBeNull();
    expect(lienValide([l('1', {}), l('2', { expire_le: '2027-01-02T00:00:00Z' })], 'c', n)?.id).toBe('2');
  });
});
