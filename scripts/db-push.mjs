// npm run db:push — applique les migrations au projet Supabase distant.
// Prérequis : SUPABASE_ACCESS_TOKEN et SUPABASE_DB_PASSWORD dans .env (jamais commités).
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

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
