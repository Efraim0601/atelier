// Copie packages/payments/src dans supabase/functions/_shared/payments : les Edge Functions
// (Deno) ne peuvent importer que des fichiers sous supabase/. Lancé par `npm run db:push`
// et vérifié par tools/functions-sync.test.ts (la copie doit rester identique).
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
const src = 'packages/payments/src';
const dst = 'supabase/functions/_shared/payments';
rmSync(dst, { recursive: true, force: true });
mkdirSync(dst, { recursive: true });
for (const f of readdirSync(src)) if (f.endsWith('.ts')) cpSync(`${src}/${f}`, `${dst}/${f}`);
console.log(`payments → ${dst}`);
