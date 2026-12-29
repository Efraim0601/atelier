// npm run db:push — applique les migrations au projet Supabase distant.
// Prérequis : SUPABASE_ACCESS_TOKEN et SUPABASE_DB_PASSWORD dans .env (jamais commités).
import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const env = { ...process.env };
if (existsSync('.env')) {
  for (const l of readFileSync('.env', 'utf8').split('\n')) {
    const m = l.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !env[m[1]]) env[m[1]] = m[2].replace(/\s+#.*$/, '').trim();
  }
}
const ref = env.SUPABASE_PROJECT_REF || 'pobmfjsjcpdtarcyfcfz';
if (!env.SUPABASE_ACCESS_TOKEN || !env.SUPABASE_DB_PASSWORD) {
  console.error('SUPABASE_ACCESS_TOKEN et SUPABASE_DB_PASSWORD requis dans .env — voir docs/BLOCAGES.md et docs/RUNBOOK.md.');
  process.exit(1);
}
const run = (c) => execSync(c, { stdio: 'inherit', env });
run(`npx supabase link --project-ref ${ref} -p "$SUPABASE_DB_PASSWORD"`);
run('npx supabase db push -p "$SUPABASE_DB_PASSWORD"');
// Edge Functions : copie du package payments puis déploiement, avec les secrets serveur.
run('node scripts/sync-functions.mjs');
const secrets = { PAYMENT_ADAPTER: env.PAYMENT_ADAPTER, PUBLIC_PAY_URL: env.PUBLIC_PAY_URL, PAYMENT_WEBHOOK_SECRET: env.PAYMENT_WEBHOOK_SECRET, MONETBIL_SERVICE_KEY: env.MONETBIL_SERVICE_KEY, MONETBIL_SERVICE_SECRET: env.MONETBIL_SERVICE_SECRET, PRIX_ATELIER: env.PRIX_ATELIER, PRIX_PRO: env.PRIX_PRO, SB_SECRET_KEY: env.SUPABASE_SECRET_KEY };
// Fichier temporaire (0600) plutôt que la ligne de commande : les valeurs n'apparaissent pas dans `ps`.
const fichier = join(mkdtempSync(join(tmpdir(), 'atelier-')), 'secrets.env');
writeFileSync(fichier, Object.entries(secrets).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('\n'), { mode: 0o600 });
try {
  run(`npx supabase secrets set --project-ref ${ref} --env-file ${fichier}`);
} finally {
  rmSync(fichier, { force: true });
}
// Sans agrégateur choisi, retire un éventuel ancien « mock » : il confirmerait de faux paiements.
if (!env.PAYMENT_ADAPTER) run(`npx supabase secrets unset PAYMENT_ADAPTER --project-ref ${ref} --yes`);
for (const f of ['payment-link', 'public-order', 'pay-initiate', 'payment-webhook', 'subscription-charge']) run(`npx supabase functions deploy ${f} --project-ref ${ref}`);
