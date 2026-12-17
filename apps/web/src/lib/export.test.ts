import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { AtelierDB, tableOf, useDatabase } from '../db/db';
import { seedData } from '../demo/seed';
import { construireExport, csvClients } from './export';
import type { TableName } from '@atelier/core';

describe('export des données', () => {
  it('CSV au format Excel français (BOM, point-virgule, guillemets échappés)', () => {
    const s = csvClients([{ nom: 'Abena; "Clarisse"', telephone: '+237677123456', genre: 'F', notes: null, deleted_at: null } as never]);
    expect(s.startsWith('\ufeffNom;Téléphone;Genre;Notes\r\n')).toBe(true);
    expect(s).toContain('"Abena; ""Clarisse"""');
  });

  it('ZIP complet : une table JSON par entité + CSV, sans métadonnées locales', async () => {
    useDatabase(new AtelierDB('export-test'));
    const data = seedData('2026-12-13');
    for (const [t, rows] of Object.entries(data)) await tableOf(t as TableName).bulkPut(rows.map((r) => ({ ...r, base_fua: { x: 'y' } })) as never);
    const files = unzipSync(await construireExport());
    const clients = JSON.parse(strFromU8(files['donnees/client.json']!)) as Record<string, unknown>[];
    expect(clients).toHaveLength(6);
    expect(clients[0]).not.toHaveProperty('base_fua');
    const cmds = strFromU8(files['commandes.csv']!);
    expect(cmds).toContain('2026-048;Abena Clarisse;Robe kaba, pagne wax bleu, manches ballon;14 déc.;Essayage;45000;15000');
  });
});
