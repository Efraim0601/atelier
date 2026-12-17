// Serveur mock : remplace Supabase en dev/test (aucun compte requis).
// - /sync/push, /sync/pull : même contrat que la RPC `sync_push` et le pull différentiel ;
// - /public/*, /payment-link, /subscription/charge, /webhook/payment : mêmes handlers que
//   les Edge Functions (supabase/functions/_shared/handlers.ts), avec PAYMENT_ADAPTER=mock.
// Lancement : npx tsx tools/mock-server.ts  (port 8787, ou MOCK_PORT)
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { mergeRow, SYNC_TABLES, type Row, type TableName } from '../packages/core/src/index';
import { Serveur, type Store } from '../supabase/functions/_shared/handlers';

type R = Row & { atelier_id: string; synced_at?: string };

export function creerMockServeur(opts: { fichier?: string; publicPayUrl?: string; delaiMs?: number } = {}) {
  const tables = new Map<string, Map<string, R>>();
  for (const t of SYNC_TABLES) tables.set(t, new Map());
  if (opts.fichier && existsSync(opts.fichier)) {
    const data = JSON.parse(readFileSync(opts.fichier, 'utf8')) as Record<string, R[]>;
    for (const [t, rows] of Object.entries(data)) tables.set(t, new Map(rows.map((r) => [r.id, r])));
  }
  let dernier = 0;
  const horodater = () => {
    dernier = Math.max(Date.now(), dernier + 1);
    return new Date(dernier).toISOString();
  };
  const persister = () => {
    if (!opts.fichier) return;
    const out: Record<string, R[]> = {};
    for (const [t, m] of tables) out[t] = [...m.values()];
    writeFileSync(opts.fichier, JSON.stringify(out));
  };

  // Abonnés SSE (/events) : équivalent du Realtime Supabase pour les écritures serveur.
  const abonnes = new Set<{ atelier: string; res: ServerResponse }>();
  const diffuser = (atelier: string, table: string) => {
    for (const a of abonnes) if (a.atelier === atelier) a.res.write(`data: ${JSON.stringify({ table })}\n\n`);
  };

  const store: Store = {
    async get(table, id) {
      return (tables.get(table)?.get(id) as never) ?? null;
    },
    async find(table, where) {
      return [...(tables.get(table)?.values() ?? [])].filter((r) => Object.entries(where).every(([k, v]) => r[k] === v)) as never;
    },
    async put(table, row) {
      const m = tables.get(table)!;
      const avant = m.get(row.id);
      const n = new Date().toISOString();
      const fua: Record<string, string> = { ...((avant?.field_updated_at as Record<string, string>) ?? {}) };
      for (const k of Object.keys(row)) if (!avant || JSON.stringify(avant[k]) !== JSON.stringify(row[k])) fua[k] = n;
      const r = { ...row, updated_at: n, version: ((avant?.version as number) ?? 0) + 1, field_updated_at: fua, synced_at: horodater() } as R;
      m.set(r.id, r);
      persister();
      diffuser(r.atelier_id, table);
      return r as never;
    },
  };

  const serveur = new Serveur(store, { adapter: 'mock', publicPayUrl: opts.publicPayUrl ?? 'http://localhost:5174' });
  /** Compteurs pour les tests (doublons, etc.). */
  const stats = { pushes: 0 };

  async function lireJson(req: IncomingMessage): Promise<Record<string, unknown>> {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const s = Buffer.concat(chunks).toString('utf8');
    return s ? (JSON.parse(s) as Record<string, unknown>) : {};
  }

  function repondre(res: ServerResponse, code: number, body: unknown) {
    res.writeHead(code, {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type,x-atelier-id,authorization',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
    });
    res.end(JSON.stringify(body));
  }

  const http = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      const atelierId = String(req.headers['x-atelier-id'] ?? '');
      if (req.method === 'OPTIONS') return repondre(res, 204, {});
      if (url.pathname === '/events' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'access-control-allow-origin': '*' });
        res.write(': ok\n\n');
        const a = { atelier: url.searchParams.get('atelier') ?? '', res };
        abonnes.add(a);
        req.on('close', () => abonnes.delete(a));
        return;
      }

      if (url.pathname === '/sync/push' && req.method === 'POST') {
        if (!atelierId) return repondre(res, 401, { error: 'atelier requis' });
        const { items } = (await lireJson(req)) as { items: { table: TableName; row: R; base_fua: Record<string, string> | null }[] };
        stats.pushes++;
        const out: R[] = [];
        for (const it of items) {
          if (it.row.atelier_id !== atelierId) return repondre(res, 403, { error: 'atelier_id' });
          const m = tables.get(it.table);
          if (!m) return repondre(res, 400, { error: 'table' });
          const courant = m.get(it.row.id);
          if (courant && courant.atelier_id !== atelierId) return repondre(res, 403, { error: 'atelier_id' });
          const { row } = mergeRow(it.table, courant, it.row, it.base_fua);
          const r = { ...row, synced_at: horodater() } as R;
          m.set(r.id, r);
          out.push(r);
        }
        persister();
        return repondre(res, 200, { rows: out });
      }

      if (url.pathname === '/sync/pull' && req.method === 'GET') {
        if (!atelierId) return repondre(res, 401, { error: 'atelier requis' });
        const table = url.searchParams.get('table') ?? '';
        const since = url.searchParams.get('since');
        const limit = Number(url.searchParams.get('limit') ?? 500);
        const rows = [...(tables.get(table)?.values() ?? [])]
          .filter((r) => r.atelier_id === atelierId && (!since || String(r.synced_at) > since))
          .sort((a, b) => String(a.synced_at).localeCompare(String(b.synced_at)))
          .slice(0, limit);
        return repondre(res, 200, { rows, cursor: rows.length ? rows[rows.length - 1]!.synced_at : since });
      }

      const mPub = url.pathname.match(/^\/public\/([^/]+)\/([^/]+)$/);
      if (mPub && req.method === 'GET') {
        const v = await serveur.vuePublique(decodeURIComponent(mPub[1]!), decodeURIComponent(mPub[2]!), url.searchParams.get('t') ?? '');
        return v ? repondre(res, 200, v) : repondre(res, 404, { error: 'introuvable' });
      }
      if (url.pathname === '/public/pay' && req.method === 'POST') {
        const b = (await lireJson(req)) as { slug: string; numero: string; t: string; telephone: string; moyen: 'om' | 'momo' };
        return repondre(res, 200, await serveur.payer(b.slug, b.numero, b.t, b.telephone, b.moyen));
      }
      if (url.pathname === '/public/status' && req.method === 'GET') {
        return repondre(res, 200, (await serveur.statut(url.searchParams.get('ref') ?? '')) ?? { status: 'inconnu' });
      }
      if (url.pathname === '/payment-link' && req.method === 'POST') {
        const b = (await lireJson(req)) as { commande_id: string };
        return repondre(res, 200, await serveur.creerLien(atelierId, b.commande_id));
      }
      if (url.pathname === '/subscription/charge' && req.method === 'POST') {
        const b = (await lireJson(req)) as Parameters<Serveur['souscrire']>[1];
        return repondre(res, 200, await serveur.souscrire(atelierId, b));
      }
      if (url.pathname === '/webhook/payment' && req.method === 'POST') {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const r = new Request('http://x/webhook', { method: 'POST', headers: req.headers as Record<string, string>, body: Buffer.concat(chunks) });
        return repondre(res, 200, await serveur.webhook(r));
      }
      // outils de test
      if (url.pathname === '/__dump' && req.method === 'GET') {
        const out: Record<string, R[]> = {};
        for (const [t, m] of tables) out[t] = [...m.values()];
        return repondre(res, 200, { tables: out, stats });
      }
      if (url.pathname === '/__seed' && req.method === 'POST') {
        // Charge l'atelier de démo (mêmes données que l'app) : tests de la page publique.
        const b = (await lireJson(req)) as { aujourdhui?: string };
        const { seedData } = await import('../apps/web/src/demo/seed');
        const data = seedData(b.aujourdhui ?? new Date().toISOString().slice(0, 10));
        for (const [t, rows] of Object.entries(data)) for (const r of rows as unknown as R[]) tables.get(t)!.set(r.id, { ...r, synced_at: horodater() });
        persister();
        return repondre(res, 200, { ok: true });
      }
      if (url.pathname === '/__patch' && req.method === 'POST') {
        const b = (await lireJson(req)) as { table: string; id: string; champs: Record<string, unknown> };
        const r = tables.get(b.table)?.get(b.id);
        if (!r) return repondre(res, 404, { error: 'introuvable' });
        tables.get(b.table)!.set(b.id, { ...r, ...b.champs, synced_at: horodater() });
        return repondre(res, 200, { ok: true });
      }
      if (url.pathname === '/__reset' && req.method === 'POST') {
        for (const m of tables.values()) m.clear();
        stats.pushes = 0;
        persister();
        return repondre(res, 200, { ok: true });
      }
      return repondre(res, 404, { error: 'route' });
    } catch (e) {
      return repondre(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }
  });
  return { http, store, serveur, tables, stats };
}

const estPrincipal = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()!);
if (estPrincipal) {
  const port = Number(process.env.MOCK_PORT ?? 8787);
  const { http } = creerMockServeur({ fichier: process.env.MOCK_DB, publicPayUrl: process.env.PUBLIC_PAY_URL });
  http.listen(port, () => console.log(`mock-server prêt sur http://localhost:${port}`));
}
