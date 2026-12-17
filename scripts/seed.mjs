// npm run seed — charge l'atelier de démonstration dans le serveur mock (s'il tourne),
// puis indique l'URL qui charge les mêmes données dans le navigateur (base locale IndexedDB).
const mock = process.env.VITE_MOCK_URL || 'http://localhost:8787';
try {
  const r = await fetch(`${mock}/__seed`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  console.log(r.ok ? `Serveur mock (${mock}) : atelier de démo chargé.` : `Serveur mock : erreur ${r.status}.`);
} catch {
  console.log(`Serveur mock injoignable (${mock}) : lancez « npm run dev:all » puis relancez « npm run seed ».`);
}
console.log('Navigateur : ouvrez http://localhost:5173/?demo=1 (Atelier Ngono, patronne ; ajoutez &role=membre pour la vue de Bertrand).');
