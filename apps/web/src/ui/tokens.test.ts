import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import * as tokens from './tokens';

const hex = (s: string) => [...s.matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)].map((m) => normaliser(m[0]));
function normaliser(c: string) {
  const h = c.toUpperCase();
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h;
}
const connues = new Set(hex(JSON.stringify(tokens)));

function fichiers(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
}

describe('tokens', () => {
  it('recensent toutes les couleurs du prototype', () => {
    const proto = new Set(readdirSync('design/prototype').flatMap((f) => hex(readFileSync(`design/prototype/${f}`, 'utf8'))));
    expect([...proto].filter((c) => !connues.has(c))).toEqual([]);
  });
  it('aucun écran n’utilise de couleur hors tokens', () => {
    const src = [...fichiers('apps/web/src'), ...fichiers('apps/public/src')].filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith('.test.ts') && !f.includes('/demo/'));
    const hors = src.flatMap((f) => hex(readFileSync(f, 'utf8')).filter((c) => !connues.has(c)).map((c) => `${f}: ${c}`));
    expect(hors).toEqual([]);
  });
});
