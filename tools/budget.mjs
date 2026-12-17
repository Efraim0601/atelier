// npm run budget (après npm run build) — vérifie les budgets de poids du PROMPT §8 et §6.
// - apps/web : JS chargé au démarrage (scripts de index.html + modulepreload) < 250 Ko gzip ;
// - apps/public : poids total (HTML + JS + CSS + polices) < 150 Ko gzip.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const gz = (f) => gzipSync(readFileSync(f), { level: 9 }).length;
const ko = (n) => `${(n / 1024).toFixed(1)} Ko`;
let ok = true;

const html = readFileSync('apps/web/dist/index.html', 'utf8');
const initiaux = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
const web = initiaux.reduce((s, f) => s + gz(join('apps/web/dist', f)), 0);
console.log(`apps/web    JS initial : ${ko(web)} gzip (budget 250 Ko) — ${initiaux.join(', ')}`);
if (web > 250 * 1024) ok = false;

const tous = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? tous(join(d, f)) : [join(d, f)]));
const pub = tous('apps/public/dist').filter((f) => /\.(html|js|css|woff2)$/.test(f)).reduce((s, f) => s + (f.endsWith('.woff2') ? statSync(f).size : gz(f)), 0);
console.log(`apps/public total      : ${ko(pub)} gzip (budget 150 Ko)`);
if (pub > 150 * 1024) ok = false;

if (!ok) {
  console.error('Budget dépassé.');
  process.exit(1);
}
