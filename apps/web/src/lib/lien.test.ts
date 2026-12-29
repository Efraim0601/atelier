import { describe, expect, it } from 'vitest';
import { lienPublic } from './lien';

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
