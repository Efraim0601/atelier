import { describe, expect, it } from 'vitest';
import * as f from '../src/format';

describe('format', () => {
  it('montants', () => {
    expect(f.fmtMontant(45000)).toBe('45 000');
    expect(f.fmtMontant(1234567)).toBe('1 234 567');
    expect(f.fmtMontant(-5)).toBe('0');
    expect(f.fmtMontant(999.6)).toBe('1 000');
    expect(f.fmtF(15000)).toBe('15 000 F');
    expect(f.parseMontant('45 000')).toBe(45000);
    expect(f.parseMontant('45000F')).toBe(45000);
    expect(f.parseMontant('')).toBe(0);
    expect(f.parseMontant(null)).toBe(0);
    expect(f.parseMontant(12)).toBe(12);
  });

  it('dates', () => {
    expect(f.toISODate(new Date(2026, 11, 13))).toBe('2026-12-13');
    expect(f.fromISODate('2026-12-13').getDate()).toBe(13);
    expect(f.addDays('2026-12-13', 14)).toBe('2026-12-27');
    expect(f.addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(f.diffDays('2026-12-13', '2026-12-11')).toBe(-2);
    expect(f.diffDays('2026-03-28', '2026-03-30')).toBe(2);
    expect(f.fmtJourMois('2026-12-14')).toBe('14 déc.');
    expect(f.fmtDateLongue('2026-12-27')).toBe('27 déc. 2026');
    expect(f.fmtHeure(new Date(2026, 11, 13, 8, 5))).toBe('08:05');
  });

  it('salutation selon l’heure', () => {
    expect(f.salutation(new Date(2026, 11, 13, 18, 42))).toBe('Bonsoir,');
    expect(f.salutation(new Date(2026, 11, 13, 9, 0))).toBe('Bonjour,');
    expect(f.salutation(new Date(2026, 11, 13, 2, 0))).toBe('Bonsoir,');
  });

  it('téléphones', () => {
    expect(f.toE164('6 77 12 34 56')).toBe('+237677123456');
    expect(f.toE164('+237 677 12 34 56')).toBe('+237677123456');
    expect(f.toE164('00237677123456')).toBe('+237677123456');
    expect(f.toE164('123')).toBeNull();
    expect(f.toE164(null)).toBeNull();
    expect(f.fmtTelephone('+237677123456')).toBe('6 77 12 34 56');
    expect(f.fmtTelephone('677123456')).toBe('6 77 12 34 56');
    expect(f.fmtTelephone('+33123')).toBe('+33123');
    expect(f.fmtTelephone(null)).toBe('');
    expect(f.waLink('+237677123456')).toBe('https://wa.me/237677123456');
    expect(f.waLink('+237677123456', 'Bonjour à vous')).toBe('https://wa.me/237677123456?text=Bonjour%20%C3%A0%20vous');
    expect(f.waLink(null)).toBe('https://wa.me/');
  });

  it('noms', () => {
    expect(f.initiales('Abena Clarisse')).toBe('AC');
    expect(f.initiales('Paul (apprenti)')).toBe('P');
    expect(f.initiales('Mbarga Lucie (fille)')).toBe('ML');
    expect(f.nomCourt('Abena Clarisse', 'Mme')).toBe('Mme Abena');
    expect(f.nomCourt('Abena Clarisse')).toBe('Abena');
    expect(f.nomComplet('Abena Clarisse', 'Mme')).toBe('Mme Abena Clarisse');
    expect(f.nomComplet('Abena Clarisse', null)).toBe('Abena Clarisse');
    expect(f.nomAbrege('Abena Clarisse')).toBe('Abena C.');
    expect(f.nomAbrege('Paul')).toBe('Paul');
  });

  it('normalisation de recherche', () => {
    expect(f.normaliser('  Aïcha  Dé ')).toBe('aichade');
  });

  it('centimètres et durées', () => {
    expect(f.fmtCm(38)).toBe('38');
    expect(f.fmtCm(38.55)).toBe('38,6');
    expect(f.fmtCm(null)).toBe('');
    expect(f.fmtCm(NaN)).toBe('');
    expect(f.parseCm('38,5')).toBe(38.5);
    expect(f.parseCm('')).toBeNull();
    expect(f.parseCm('.')).toBeNull();
    expect(f.fmtDuree(42)).toBe('0:42');
    expect(f.fmtDuree(125)).toBe('2:05');
    expect(f.fmtDuree(null)).toBe('0:00');
  });
});
