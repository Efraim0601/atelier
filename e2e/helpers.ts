import { expect, type BrowserContext, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

/** Date du prototype : samedi soir 13 déc. 2026, 18:42 (« Bonsoir », « Demain · 14 déc. »). */
export const DATE_PROTO = new Date('2026-12-13T18:42:00+01:00');

export async function ouvrirDemo(page: Page, chemin = '/', opts: { attente?: number; context?: BrowserContext; enLigne?: boolean; sync?: boolean } = {}) {
  await page.clock.setFixedTime(DATE_PROTO);
  await page.goto(`/?demo=1&attente=${opts.attente ?? 3}${opts.sync ? '' : '&nosync=1'}`);
  await expect(page.locator('#root')).not.toBeEmpty();
  if (chemin !== '/') {
    await page.evaluate((c) => {
      history.pushState(null, '', c);
      dispatchEvent(new PopStateEvent('popstate'));
    }, chemin);
  }
  if (opts.context && !opts.enLigne) await opts.context.setOffline(true);
  await page.evaluate(() => document.fonts.ready);
}

export const SEUIL = 0.015;

/** Compare l'écran à design/captures/<nom>.png (390×844 @2x). Renvoie la part de pixels différents. */
export async function comparer(page: Page, nom: string): Promise<number> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  const shot = PNG.sync.read(await page.screenshot({ animations: 'disabled', caret: 'hide' }));
  const ref = PNG.sync.read(readFileSync(`design/captures/${nom}.png`));
  const { width, height } = ref;
  const diff = new PNG({ width, height });
  const n = pixelmatch(ref.data, shot.data, diff.data, width, height, { threshold: 0.1, includeAA: false });
  const ratio = n / (width * height);
  mkdirSync('test-results/visuel', { recursive: true });
  writeFileSync(`test-results/visuel/${nom}.actual.png`, PNG.sync.write(shot));
  writeFileSync(`test-results/visuel/${nom}.diff.png`, PNG.sync.write(diff));
  console.log(`[visuel] ${nom}: ${(ratio * 100).toFixed(2)} %`);
  if (ratio >= SEUIL || process.env.E2E_DIAG) console.log(diagnostic(ref, shot, diff));
  // In CI the artifact is not always reachable: the image itself goes into the log, on failure only.
  if (ratio >= SEUIL && process.env.CI) console.log(`[capture ${nom}] ${PNG.sync.write(shot).toString('base64')} [/capture]`);
  return ratio;
}

/** Où sont les pixels différents : bandes de 40 px CSS et les zones les plus touchées, avec couleurs. */
function diagnostic(ref: PNG, shot: PNG, diff: PNG): string {
  const { width, height } = ref;
  const cell = 40; // px image = 20 px CSS
  const cols = Math.ceil(width / cell);
  const counts = new Map<number, number>();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (diff.data[i] === 255 && diff.data[i + 1] === 0 && diff.data[i + 2] === 0) {
        const k = Math.floor(y / cell) * cols + Math.floor(x / cell);
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const lignes = top.map(([k, n]) => {
    const cx = (k % cols) * cell, cy = Math.floor(k / cols) * cell;
    const px = (img: PNG) => { const i = ((cy + cell / 2) * width + cx + cell / 2) * 4; return `${img.data[i]},${img.data[i + 1]},${img.data[i + 2]}`; };
    return `  css(${cx / 2},${cy / 2}) ${n}px ref=${px(ref)} app=${px(shot)}`;
  });
  return `[diag]\n${lignes.join('\n')}`;
}
