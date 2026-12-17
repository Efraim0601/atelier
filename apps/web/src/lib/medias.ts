// Médias locaux : compression (images ≤ 1280 px, JPEG q 0,75 ; audio Opus 24 kbps),
// stockage Dexie, envoi au Storage après la donnée.
import { db } from '../db/db';
import { nowISO, uuid } from '../db/repo';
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

export async function urlMedia(ref: string | null | undefined): Promise<string | null> {
  if (!ref) return null;
  if (ref.startsWith('local:')) {
    const b = await db.blobs.get(ref.slice(6));
    return b ? URL.createObjectURL(b.blob) : null;
  }
  return ref;
}

/** Envoi des médias en attente vers Supabase Storage (après la synchro des données). */
export async function televerserMedias() {
  if (config.syncMode !== 'supabase') return;
  const { getSupabase } = await import('./supabase');
  const sb = await getSupabase();
  const enAttente = await db.blobs.where('uploaded').equals(0).toArray();
  for (const b of enAttente) {
    const bucket = b.mime.startsWith('audio') ? 'notes-vocales' : 'photos';
    const chemin = `${b.atelier_id}/${b.entity_id}/${b.id}`;
    const { error } = await sb.storage.from(bucket).upload(chemin, b.blob, { contentType: b.mime, upsert: true });
    if (!error) await db.blobs.update(b.id, { uploaded: 1 });
  }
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
