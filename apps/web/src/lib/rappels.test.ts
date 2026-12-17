import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AtelierDB, useDatabase } from '../db/db';
import { horloge } from '../db/repo';
import { annulerRappels, planifierRappels, verifierRappels } from './rappels';

// Horloge simulée : remise le 16 déc., commande créée le 13 déc. à 18:42 (Douala, UTC+1).
const CMD = { id: 'c1', titre: 'Robe kaba', numero: '2026-061', date_remise: '2026-12-16' };
let n = 0;

describe('rappels d’échéance (hors ligne)', () => {
  beforeEach(() => {
    useDatabase(new AtelierDB(`rappels-${n++}`));
    horloge.now = () => new Date('2026-12-13T18:42:00+01:00');
  });

  it('planifie J-2, J-1 et J à 8 h puis les déclenche une seule fois à l’heure dite', async () => {
    const rs = await planifierRappels(CMD, 'Abena Clarisse');
    expect(rs.map((r) => r.libelle)).toEqual(['J-2', 'J-1', 'J']);
    const afficher = vi.fn();

    expect(await verifierRappels(afficher, new Date('2026-12-14T07:59:00+01:00'))).toEqual([]);
    const j2 = await verifierRappels(afficher, new Date('2026-12-14T08:00:00+01:00'));
    expect(j2.map((r) => r.libelle)).toEqual(['J-2']);
    expect(afficher).toHaveBeenCalledWith('Remise dans 2 jours · Robe kaba', 'Abena Clarisse — commande n° 2026-061', 'c1:J-2');
    expect(await verifierRappels(afficher, new Date('2026-12-14T12:00:00+01:00'))).toEqual([]);

    // Appareil resté éteint deux jours : les rappels manqués partent au réveil, sans doublon.
    const rattrapage = await verifierRappels(afficher, new Date('2026-12-16T09:00:00+01:00'));
    expect(rattrapage.map((r) => r.libelle)).toEqual(['J-1', 'J']);
    expect(afficher).toHaveBeenCalledTimes(3);
  });

  it('une commande livrée ne sonne plus ; palier bloqué : rien ne s’affiche', async () => {
    await planifierRappels(CMD, 'Abena');
    await annulerRappels('c1');
    const afficher = vi.fn();
    expect(await verifierRappels(afficher, new Date('2026-12-20T09:00:00+01:00'))).toEqual([]);
    await planifierRappels(CMD, 'Abena');
    expect(await verifierRappels(afficher, new Date('2026-12-20T09:00:00+01:00'), false)).toEqual([]);
    expect(afficher).not.toHaveBeenCalled();
  });
});
