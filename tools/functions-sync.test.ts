import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

describe('Edge Functions', () => {
  it('la copie de packages/payments sous supabase/functions est à jour (node scripts/sync-functions.mjs)', () => {
    const src = 'packages/payments/src';
    const dst = 'supabase/functions/_shared/payments';
    const fichiers = readdirSync(src).filter((f) => f.endsWith('.ts'));
    expect(readdirSync(dst).sort()).toEqual(fichiers.sort());
    for (const f of fichiers) expect(readFileSync(`${dst}/${f}`, 'utf8'), f).toBe(readFileSync(`${src}/${f}`, 'utf8'));
  });
});
