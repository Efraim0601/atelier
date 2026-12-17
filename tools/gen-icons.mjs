// Génère les icônes PNG (PWA + Android) et l'écran de démarrage à partir de apps/web/public/icon.svg,
// rendus par Chromium (aucune dépendance d'image). Couleurs du prototype : vert #155E4A, fond #F5F2EC.
// Usage : node tools/gen-icons.mjs
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const svg = readFileSync('apps/web/public/icon.svg', 'utf8');
// Variante « maskable » : fond plein, pictogramme réduit à la zone sûre (80 %).
const interieur = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace('<rect width="512" height="512" rx="112" fill="#155E4A"/>', '');
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#155E4A"/><g transform="translate(51.2 51.2) scale(.8)">${interieur}</g></svg>`;

const cibles = [
  ['apps/web/public/icon-192.png', svg, 192, 192, 'transparent'],
  ['apps/web/public/icon-512.png', svg, 512, 512, 'transparent'],
  ['apps/web/public/icon-512-maskable.png', maskable, 512, 512, '#155E4A'],
  ['apps/web/public/apple-touch-icon.png', maskable, 180, 180, '#155E4A'],
  ['apps/mobile/resources/icon.png', maskable, 1024, 1024, '#155E4A'],
  ['apps/mobile/resources/icon-foreground.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g transform="translate(102.4 102.4) scale(.6)">${interieur}</g></svg>`, 1024, 1024, 'transparent'],
  ['apps/mobile/resources/splash.png', svg, 2732, 2732, '#F5F2EC', 0.22],
];

const navigateur = await chromium.launch();
const page = await navigateur.newPage();
for (const [chemin, source, w, h, fond, part = 1] of cibles) {
  await page.setViewportSize({ width: w, height: h });
  const taille = Math.round(w * part);
  await page.setContent(`<html><body style="margin:0;background:${fond};display:flex;align-items:center;justify-content:center;width:${w}px;height:${h}px">${source.replace('<svg ', `<svg width="${taille}" height="${taille}" `)}</body></html>`);
  mkdirSync(chemin.split('/').slice(0, -1).join('/'), { recursive: true });
  writeFileSync(chemin, await page.screenshot({ omitBackground: fond === 'transparent' }));
  console.log(chemin);
}
await navigateur.close();
