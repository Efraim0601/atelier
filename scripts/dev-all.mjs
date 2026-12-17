// npm run dev:all — serveur mock (8787) + app atelier (5173) + page publique (5174), sans compte ni secret.
import { spawn } from 'node:child_process';

const procs = [
  ['mock', 'npx', ['tsx', 'tools/mock-server.ts']],
  ['web', 'npm', ['run', 'dev', '-w', 'apps/web']],
  ['public', 'npm', ['run', 'dev', '-w', 'apps/public']],
].map(([nom, cmd, args]) => {
  const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
  const prefixe = (d) => process.stdout.write(String(d).replace(/^(?=.)/gm, `[${nom}] `));
  p.stdout.on('data', prefixe);
  p.stderr.on('data', prefixe);
  return p;
});
console.log('\nApp atelier : http://localhost:5173  ·  démo : http://localhost:5173/?demo=1\n');
const arreter = () => procs.forEach((p) => p.kill());
process.on('SIGINT', arreter);
process.on('SIGTERM', arreter);
