// Médias locaux : compression (images ≤ 1280 px, JPEG q 0,75 ; audio Opus 24 kbps),
// stockage Dexie, envoi au Storage après la donnée.
import { db, tableOf, type BlobEntry } from '../db/db';
import { nowISO, uuid, write } from '../db/repo';
import { config } from './config';
import type { TableName } from '@atelier/core';

export async function compresserImage(f: Blob, max = 1280, q = 0.75): Promise<Blob> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k);
  const h = Math.round(bmp.height * k);
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  return canvas.convertToBlob({ type: 'image/jpeg', quality: q });
}

/** Enregistre un média localement ; renvoie une URL « local:<id> » stockée dans l'entité. */
export async function stockerMedia(atelierId: string, table: TableName, entityId: string, field: string, blob: Blob): Promise<string> {
  const id = uuid();
  await db.blobs.put({ id, atelier_id: atelierId, table, entity_id: entityId, field, blob, mime: blob.type, uploaded: 0, created_at: nowISO() });
  return `local:${id}`;
}

/**
 * URL affichable d'un média. « local:<id> » : pas encore envoyé ; « storage:<bucket>/<chemin> » : envoyé.
 * Un média d'un autre appareil est téléchargé une fois puis gardé sur le téléphone (lisible hors ligne).
 */
export async function urlMedia(ref: string | null | undefined): Promise<string | null> {
  if (!ref) return null;
  const distant = ref.match(/^storage:([^/]+)\/(.+)$/);
  if (!distant && !ref.startsWith('local:')) return ref;
  const id = distant ? distant[2]!.split('/').pop()! : ref.slice(6);
  const b = await db.blobs.get(id);
  if (b) return URL.createObjectURL(b.blob);
  if (!distant || config.syncMode !== 'supabase') return null;
  const { getSupabase } = await import('./supabase');
  const { data } = await (await getSupabase()).storage.from(distant[1]!).download(distant[2]!).catch(() => ({ data: null }));
  if (!data) return null;
  const [atelier_id = '', entity_id = ''] = distant[2]!.split('/');
  await db.blobs.put({ id, atelier_id, table: 'commande', entity_id, field: '', blob: data, mime: data.type, uploaded: 1, created_at: nowISO() });
  return URL.createObjectURL(data);
}

/** Envoi des médias en attente vers Supabase Storage, puis remplacement de la référence locale dans la donnée. */
export async function televerserMedias() {
  if (config.syncMode !== 'supabase') return;
  const { getSupabase } = await import('./supabase');
  const sb = await getSupabase();
  const enAttente = await db.blobs.where('uploaded').equals(0).toArray();
  for (const b of enAttente) {
    const bucket = b.mime.startsWith('audio') ? 'notes-vocales' : 'photos';
    const chemin = `${b.atelier_id}/${b.entity_id}/${b.id}`;
    const { error } = await sb.storage.from(bucket).upload(chemin, b.blob, { contentType: b.mime, upsert: true });
    if (error) continue;
    await publierReference(b, `storage:${bucket}/${chemin}`);
    await db.blobs.update(b.id, { uploaded: 1 });
  }
}

/** La donnée est cherchée par sa référence : `entity_id` d'une nouvelle commande est celui du brouillon. */
export async function publierReference(b: Pick<BlobEntry, 'id' | 'table' | 'field'>, ref: string) {
  const lignes = (await tableOf(b.table).toArray()) as unknown as Record<string, unknown>[];
  for (const r of lignes) if (r[b.field] === `local:${b.id}`) await write(b.table, { ...r, [b.field]: ref } as never);
}

/** Enregistreur de note vocale (MediaRecorder, Opus 24 kbps). */
export async function demarrerEnregistrement(): Promise<{ arreter: () => Promise<{ blob: Blob; duree: number }> }> {
  const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
  const rec = new MediaRecorder(flux, { mimeType: mime || undefined, audioBitsPerSecond: 24000 });
  const morceaux: Blob[] = [];
  rec.ondataavailable = (e) => morceaux.push(e.data);
  const debut = Date.now();
  rec.start();
  return {
    arreter: () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          flux.getTracks().forEach((t) => t.stop());
          resolve({ blob: new Blob(morceaux, { type: rec.mimeType || 'audio/webm' }), duree: Math.round((Date.now() - debut) / 1000) });
        };
        rec.stop();
      }),
  };
}
