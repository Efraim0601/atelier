import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/global.css';
import { App } from './App';
import { SyncEngine } from './sync/engine';
import { HttpTransport } from './sync/transport';
import { getMeta } from './db/db';
import { config } from './lib/config';
import { chargerDemo } from './demo/seed';
import { afficherNotification, verifierRappels } from './lib/rappels';
import { televerserMedias } from './lib/medias';
import type { Session } from './lib/session';

async function demarrer() {
  const params = new URLSearchParams(location.search);
  // Démo figée (régression visuelle) : pas de synchro pendant la session de l'onglet.
  if (params.has('nosync')) sessionStorage.setItem('nosync', '1');
  params.delete('nosync');
  if (params.has('demo')) {
    // Un lien de démo ne doit jamais effacer un vrai atelier présent sur ce téléphone.
    const reel = await getMeta<Session | null>('session', null);
    if (!reel || reel.demo) await chargerDemo({ enAttente: Number(params.get('attente') ?? 3), membre: params.get('role') === 'membre' });
    params.delete('demo');
    params.delete('attente');
    params.delete('role');
    history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : ''));
  }

  const session = await getMeta<Session | null>('session', null);
  const atelierId = () => session?.atelier_id ?? null;
  let transport: import('./sync/transport').SyncTransport | null = null;
  if (sessionStorage.getItem('nosync')) transport = null;
  else if (config.syncMode === 'mock') transport = new HttpTransport(config.mockUrl, atelierId);
  else if (config.syncMode === 'supabase' && session && !session.demo) {
    const { getSupabase } = await import('./lib/supabase');
    const { SupabaseTransport } = await import('./sync/supabase');
    transport = new SupabaseTransport(await getSupabase());
  }
  const engine = new SyncEngine(session ? transport : null, televerserMedias);
  // Paiement à distance reçu (webhook → serveur → Realtime/SSE → synchro) : notification locale.
  engine.surPaiementDistant = (p) => {
    void (async () => {
      const { db } = await import('./db/db');
      const { fmtF } = await import('@atelier/core');
      const c = await db.commande.get(String(p.commande_id));
      const cl = c ? await db.client.get(c.client_id) : undefined;
      await afficherNotification(`Paiement reçu · ${fmtF(Number(p.montant))}`, c ? `${cl?.nom ?? ''} — ${c.titre} n° ${c.numero}` : '', `paiement:${p.id}`);
    })().catch(() => undefined);
  };
  engine.demarrer();

  const rappels = () => void verifierRappels(afficherNotification);
  rappels();
  setInterval(rappels, 60_000);

  if (import.meta.env.PROD && 'serviceWorker' in navigator && !params.has('nosw')) {
    navigator.serviceWorker.register('/sw.js', { type: 'module' }).then(async (reg) => {
      const r = reg as ServiceWorkerRegistration & { periodicSync?: { register(tag: string, o: { minInterval: number }): Promise<void> } };
      await r.periodicSync?.register('rappels', { minInterval: 60 * 60 * 1000 }).catch(() => undefined);
    });
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App engine={engine} />
    </StrictMode>,
  );
}

void demarrer();
