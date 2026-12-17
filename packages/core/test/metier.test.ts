import { describe, expect, it } from 'vitest';
import * as m from '../src/metier';
import type { Commande } from '../src/types';

const J = '2026-12-13';
const cmd = (statut: number, remise: string, numero = '2026-001'): Pick<Commande, 'statut_index' | 'etapes' | 'date_remise' | 'numero' | 'deleted_at'> => ({
  statut_index: statut,
  etapes: m.initEtapes(m.ETAPES_DEFAUT, '2026-12-01T10:00:00Z'),
  date_remise: remise,
  numero,
  deleted_at: null,
});

describe('étapes', () => {
  it('initialisation, avance, retour', () => {
    const c = cmd(0, '2026-12-20');
    expect(c.etapes[0]!.fait_le).toBe('2026-12-01T10:00:00Z');
    expect(c.etapes[1]!.fait_le).toBeNull();
    const a = m.avancerEtape(c, 'T1')!;
    expect(a.statut_index).toBe(1);
    expect(a.etapes[1]!.fait_le).toBe('T1');
    expect(m.avancerEtape({ ...c, statut_index: 6 }, 'T')).toBeNull();
    const r = m.revenirEtape({ statut_index: 3, etapes: a.etapes }, 0)!;
    expect(r.statut_index).toBe(0);
    expect(r.etapes[1]!.fait_le).toBeNull();
    expect(m.revenirEtape({ statut_index: 3, etapes: a.etapes }, 3)).toBeNull();
    expect(m.revenirEtape({ statut_index: 3, etapes: a.etapes }, -1)).toBeNull();
    expect(m.indexPrete([{ libelle: 'A' }, { libelle: 'B' }, { libelle: 'C' }])).toBe(1);
    expect(m.indexLivree(c.etapes)).toBe(6);
  });
});

describe('gabarits', () => {
  it('exactement le prototype', () => {
    expect(m.GABARITS.F).toHaveLength(10);
    expect(m.GABARITS.H[9]).toBe('Entrejambe');
    expect(m.GABARITS.E).toHaveLength(8);
    const ch = m.champsGabarit('E', [28]);
    expect(ch[0]).toEqual({ label: 'Épaule', valeur_cm: 28, ordre: 0, perso: false });
    expect(ch[1]!.valeur_cm).toBeNull();
    const p = m.ajouterChampPerso(ch, ' Fente ');
    expect(p.at(-1)).toEqual({ label: 'Fente', valeur_cm: null, ordre: 8, perso: true });
    expect(m.ajouterChampPerso(ch, '  ')).toBe(ch);
    expect(m.ajouterChampPerso([], 'X')[0]!.ordre).toBe(0);
    expect(m.GENRE_LIBELLE.H).toBe('Homme');
  });
});

describe('argent', () => {
  const ps = [
    { montant: 20000, statut: 'recu' as const, deleted_at: null },
    { montant: 10000, statut: 'recu' as const, deleted_at: null },
    { montant: 5000, statut: 'en_attente' as const, deleted_at: null },
    { montant: 7000, statut: 'recu' as const, deleted_at: 'x' },
  ];
  it('reste et pourcentage', () => {
    expect(m.totalRecu(ps)).toBe(30000);
    expect(m.reste(45000, ps)).toBe(15000);
    expect(m.reste(10000, ps)).toBe(0);
    expect(m.resteEtPct(45000, 30000)).toEqual({ reste: 15000, pct: 67 });
    expect(m.resteEtPct(45000, 20000)).toEqual({ reste: 25000, pct: 44 });
    expect(m.resteEtPct(0, 10)).toEqual({ reste: 0, pct: 0 });
  });
});

describe('état, compteurs, échéances, tri', () => {
  it('états', () => {
    expect(m.etatCommande(cmd(3, '2026-12-14'), J)).toBe('cours');
    expect(m.etatCommande(cmd(1, '2026-12-11'), J)).toBe('late');
    expect(m.etatCommande(cmd(5, '2026-12-11'), J)).toBe('pret');
    expect(m.etatCommande(cmd(6, '2026-12-11'), J)).toBe('livree');
    expect(m.compteurs([cmd(3, '2026-12-14'), cmd(1, '2026-12-11'), cmd(5, '2026-12-16'), { ...cmd(0, '2026-12-20'), deleted_at: 'x' }], J)).toEqual({ cours: 1, late: 1, pret: 1, livree: 0 });
  });
  it('libellés d’échéance du prototype', () => {
    expect(m.libelleEcheance(cmd(3, '2026-12-14'), J)).toBe('Demain · 14 déc.');
    expect(m.libelleEcheance(cmd(1, '2026-12-11'), J)).toBe('En retard de 2 j');
    expect(m.libelleEcheance(cmd(5, '2026-12-16'), J)).toBe('Livraison 16 déc.');
    expect(m.libelleEcheance(cmd(2, '2026-12-20'), J)).toBe('20 déc.');
    expect(m.libelleEcheance(cmd(2, J), J)).toBe('Aujourd’hui · 13 déc.');
    expect(m.libelleRemise('2026-12-14', J)).toBe('remise demain 14 déc.');
    expect(m.libelleRemise(J, J)).toBe('remise aujourd’hui 13 déc.');
    expect(m.libelleRemise('2026-12-11', J)).toBe('remise 11 déc. · en retard de 2 j');
    expect(m.libelleRemise('2026-12-20', J)).toBe('remise le 20 déc.');
  });
  it('tri par proximité (ordre du prototype)', () => {
    const cs = [cmd(0, '2026-12-22', 'e'), cmd(2, '2026-12-20', 'd'), cmd(5, '2026-12-16', 'c'), cmd(1, '2026-12-11', 'b'), cmd(3, '2026-12-14', 'a')];
    expect(m.trierCommandes(cs, J).map((c) => c.numero)).toEqual(['a', 'b', 'c', 'd', 'e']);
    // à égalité, la commande en retard passe devant
    expect(m.trierCommandes([cmd(2, '2026-12-15', 'x'), cmd(2, '2026-12-11', 'y')], J).map((c) => c.numero)).toEqual(['y', 'x']);
    expect(m.trierCommandes([cmd(2, '2026-12-15', 'b'), cmd(2, '2026-12-15', 'a')], J).map((c) => c.numero)).toEqual(['a', 'b']);
  });
  it('filtres', () => {
    const cs = [cmd(3, '2026-12-14'), cmd(1, '2026-12-11'), cmd(5, '2026-12-16'), cmd(6, '2026-12-01')];
    expect(m.filtrerCommandes(cs, 'all', J)).toHaveLength(3);
    expect(m.filtrerCommandes(cs, 'late', J)).toHaveLength(1);
    expect(m.filtrerCommandes(cs, 'pret', J)).toHaveLength(1);
    expect(m.filtrerCommandes(cs, 'cours', J)).toHaveLength(1);
  });
  it('couleurs de carte', () => {
    expect(m.couleursCarte('late')).toEqual({ badgeBg: '#FDECEA', badgeFg: '#9A1F12', dateColor: '#B42318' });
    expect(m.couleursCarte('pret').badgeBg).toBe('#E3F5EB');
    expect(m.couleursCarte('livree').badgeFg).toBe('#0B6B3F');
    expect(m.couleursCarte('cours')).toEqual({ badgeBg: '#E6EEF8', badgeFg: '#1B4F8F', dateColor: '#5B5750' });
  });
  it('descriptions', () => {
    expect(m.descriptionCarte('Robe kaba, pagne wax bleu, manches ballon')).toBe('Robe kaba, pagne wax bleu');
    expect(m.detailModele('Robe kaba, pagne wax bleu, manches ballon')).toBe('Pagne wax bleu, manches ballon');
    expect(m.detailModele('boubou')).toBe('Boubou');
    expect(m.detailModele('')).toBe('');
    expect(m.titreDepuisDescription('Boubou brodé + foulard')).toBe('Boubou brodé');
    expect(m.titreDepuisDescription('  ')).toBe('Commande');
  });
  it('numéro séquentiel', () => {
    expect(m.prochainNumero(['2026-047', '2026-048', '2025-120'], 2026)).toBe('2026-049');
    expect(m.prochainNumero([], 2027)).toBe('2027-001');
    expect(m.prochainNumero(['2027-abc'], 2027)).toBe('2027-001');
  });
  it('rappels J-2, J-1, J à 8 h', () => {
    const r = m.rappelsEcheance('2026-12-27', new Date(2026, 11, 13, 18));
    expect(r.map((x) => x.libelle)).toEqual(['J-2', 'J-1', 'J']);
    expect(r[0]!.quand).toEqual(new Date(2026, 11, 25, 8));
    expect(m.rappelsEcheance('2026-12-14', new Date(2026, 11, 13, 18)).map((x) => x.libelle)).toEqual(['J']);
  });
});

describe('caisse', () => {
  it('périodes', () => {
    expect(m.bornesPeriode('sem', '2026-12-13')).toEqual({ debut: '2026-12-07', fin: '2026-12-13' });
    expect(m.bornesPeriode('sem', '2026-12-07')).toEqual({ debut: '2026-12-07', fin: '2026-12-13' });
    expect(m.bornesPeriode('mois', '2026-12-13')).toEqual({ debut: '2026-12-01', fin: '2026-12-31' });
  });
  it('encaissé et barres', () => {
    const p = (date: string, montant: number) => ({ date, montant, statut: 'recu' as const, deleted_at: null });
    const ps = [p('2026-12-07', 12000), p('2026-12-11', 36000), p('2026-12-13', 4000), p('2026-11-30', 9999), { ...p('2026-12-08', 1), statut: 'echoue' as const }];
    expect(m.encaissePeriode(ps, '2026-12-07', '2026-12-13')).toBe(52000);
    const b = m.barresCaisse(ps, 'sem', '2026-12-13');
    expect(b).toHaveLength(7);
    expect(b.map((x) => x.h)).toEqual([12, 0, 0, 0, 36, 0, 4]);
    expect(b[6]!.c).toBe('#F3C96B');
    expect(b[0]!.c).toBe('rgba(255,255,255,.45)');
    const mo = m.barresCaisse(ps, 'mois', '2026-12-13');
    expect(mo.map((x) => x.label)).toEqual(['S1', 'S2', 'S3', 'S4', 'S5']);
    expect(mo[1]!.c).toBe('#F3C96B');
    expect(m.barresCaisse([], 'sem', '2026-12-13')[0]!.h).toBe(0);
  });
});

describe('équipe et paliers', () => {
  it('charge membre', () => {
    expect(m.chargeMembre(2)).toEqual({ charge: 40, chargeC: '#155E4A', note: 'chargé' });
    expect(m.chargeMembre(4)).toEqual({ charge: 80, chargeC: '#D9822B', note: 'chargé' });
    expect(m.chargeMembre(9).charge).toBe(100);
    expect(m.chargeMembre(1).note).toBe('dispo');
  });
  it('blocage doux', () => {
    expect(m.blocageDoux('gratuit', 20)).toEqual({ bloque: false, lienPaiement: true, rappels: true });
    expect(m.blocageDoux('gratuit', 21)).toEqual({ bloque: true, lienPaiement: false, rappels: false });
    expect(m.blocageDoux('atelier', 500).bloque).toBe(false);
    expect(m.PRIX_PALIERS.atelier.mensuel).toBe('[PRIX]');
  });
  it('abonnement', () => {
    expect(m.dateRelanceAbonnement('2027-01-13')).toBe('2027-01-10');
    expect(m.finAbonnement('2026-12-13', 'mensuel')).toBe('2027-01-13');
    expect(m.finAbonnement('2026-12-13', 'annuel')).toBe('2027-12-13');
    expect(m.montantAbonnement(5000, 'annuel')).toBe(50000);
    expect(m.montantAbonnement(5000, 'mensuel')).toBe(5000);
  });
});

describe('tâches de l’équipe', () => {
  const et = m.initEtapes(m.ETAPES_DEFAUT, null);
  it('échéances, titres et précisions du prototype', () => {
    expect(m.echeanceTache('2026-12-11', '2026-12-13')).toBe('en retard');
    expect(m.echeanceTache('2026-12-13', '2026-12-13')).toBe('aujourd’hui');
    expect(m.echeanceTache('2026-12-14', '2026-12-13')).toBe('demain');
    expect(m.echeanceTache('2026-12-20', '2026-12-13')).toBe('20 déc.');
    expect(m.titreTache('Chemises ×2')).toBe('Chemises');
    expect(m.titreTache('Robe kaba')).toBe('Robe kaba');
    expect(m.precisionModele('Robe kaba, pagne wax bleu, manches ballon')).toBe('pagne wax bleu');
    expect(m.precisionModele('Boubou brodé + Broderie col')).toBe('broderie col');
    expect(m.precisionModele('Boubou')).toBe('');
  });
  it('couleurs selon l’état et la proximité', () => {
    const c = (statut_index: number, date_remise: string) => m.couleursTache({ statut_index, etapes: et, date_remise }, '2026-12-13');
    expect(c(1, '2026-12-11')).toEqual({ point: '#B42318', bg: '#FDECEA', fg: '#9A1F12' });
    expect(c(3, '2026-12-14')).toEqual({ point: '#1B4F8F', bg: '#FFF1E0', fg: '#8A4B10' });
    expect(c(5, '2026-12-16')).toEqual({ point: '#0B6B3F', bg: '#E6EEF8', fg: '#1B4F8F' });
    expect(c(6, '2026-12-01').point).toBe('#0B6B3F');
  });
});
