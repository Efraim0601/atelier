// npm run build:site — un seul site statique, prêt à déployer, dans dist-site/ :
//   /        app atelier (PWA)
//   /p/…     page publique de paiement (fichiers sous /_p/)
// Sans configuration : valeurs publiques de .env.example, mode Supabase. Une variable
// d'environnement VITE_* définie chez l'hébergeur a priorité. Le .env local est ignoré.
import { execSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const exemple = readFileSync(join(racine, '.env.example'), 'utf8');
const valeur = (cle) => process.env[cle] || exemple.match(new RegExp(`^${cle}=(\\S+)`, 'm'))?.[1] || '';
const mode = process.env.VITE_SYNC_MODE || 'supabase';

const env = {
  ...process.env,
  VITE_SYNC_MODE: mode,
  VITE_API_MODE: process.env.VITE_API_MODE || mode,
  VITE_SUPABASE_URL: valeur('VITE_SUPABASE_URL'),
  VITE_SUPABASE_PUBLISHABLE_KEY: valeur('VITE_SUPABASE_PUBLISHABLE_KEY'),
  VITE_PUBLIC_PAY_URL: process.env.VITE_PUBLIC_PAY_URL || 'auto',
};
const run = (cmd) => execSync(cmd, { stdio: 'inherit', cwd: racine, env });
const site = join(racine, 'dist-site');

rmSync(site, { recursive: true, force: true });
run('npm run build -w apps/web -- --outDir ../../dist-site --emptyOutDir');
run('npm run build -w apps/public -- --base=/_p/ --outDir ../../dist-site/_p --emptyOutDir');
rmSync(join(site, '_p/_redirects'), { force: true });

// Netlify (y compris glisser-déposer) et Cloudflare Pages lisent ces deux fichiers ; Vercel : vercel.json.
cpSync(join(racine, 'deploy/_redirects'), join(site, '_redirects'));
cpSync(join(racine, 'deploy/_headers'), join(site, '_headers'));
console.log('\nSite prêt : dist-site/ (app sur /, paiement sur /p/…)');
