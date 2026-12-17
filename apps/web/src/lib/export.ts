// « Exporter mes données » : archive ZIP (JSON par table + CSV lisibles + médias locaux), 100 % hors ligne.
import { SYNC_TABLES, fmtJourMois, reste, type Client, type Commande, type Paiement } from '@atelier/core';
import { db, tableOf } from '../db/db';

function csv(lignes: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Point-virgule : séparateur attendu par Excel en français.
  return '\ufeff' + lignes.map((l) => l.map(cell).join(';')).join('\r\n');
}

export function csvClients(clients: Client[]): string {
  return csv([['Nom', 'Téléphone', 'Genre', 'Notes'], ...clients.filter((c) => !c.deleted_at).map((c) => [c.nom, c.telephone, c.genre, c.notes])]);
}

export function csvCommandes(cs: Commande[], clients: Client[], ps: Paiement[]): string {
  const nom = new Map(clients.map((c) => [c.id, c.nom]));
  return csv([
    ['N°', 'Client', 'Modèle', 'Remise', 'Étape', 'Prix (F)', 'Reste (F)'],
    ...cs
      .filter((c) => !c.deleted_at)
      .sort((a, b) => a.numero.localeCompare(b.numero))
      .map((c) => [c.numero, nom.get(c.client_id), c.description, fmtJourMois(c.date_remise), c.etapes[c.statut_index]?.libelle, c.prix_total, reste(c.prix_total, ps.filter((p) => p.commande_id === c.id))]),
  ]);
}

export async function construireExport(): Promise<Uint8Array> {
  const { zipSync, strToU8 } = await import('fflate');
  const files: Record<string, Uint8Array> = {};
  for (const t of SYNC_TABLES) {
    const rows = await tableOf(t).toArray();
    files[`donnees/${t}.json`] = strToU8(JSON.stringify(rows.map(({ base_fua: _b, ...r }) => r), null, 2));
  }
  const [clients, commandes, paiements] = await Promise.all([db.client.toArray(), db.commande.toArray(), db.paiement.toArray()]);
  files['clients.csv'] = strToU8(csvClients(clients));
  files['commandes.csv'] = strToU8(csvCommandes(commandes, clients, paiements));
  for (const b of await db.blobs.toArray()) {
    const ext = b.blob.type.includes('webm') ? 'webm' : b.blob.type.includes('ogg') ? 'ogg' : 'jpg';
    files[`medias/${b.id}.${ext}`] = new Uint8Array(await b.blob.arrayBuffer());
  }
  return zipSync(files, { level: 6 });
}

export async function telechargerExport(nomAtelier: string, date: string) {
  const zip = await construireExport();
  const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nomAtelier.replace(/[^\p{L}\p{N}]+/gu, '-')}-${date}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
