import { test, expect } from '@playwright/test';
import { comparer, ouvrirDemo, SEUIL } from './helpers';

// Régression visuelle : chaque capture de design/captures/ est rejouée avec les données de démo
// (src/demo/seed.ts), hors ligne comme dans le prototype. Un échec se corrige dans l'app.
const ABENA = '0dc10000-0000-4000-8000-000000000001';
const CMD_048 = '0dc20000-0000-4000-8000-000000000048';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions([]);
});

test('01 accueil', async ({ page, context }) => {
  await ouvrirDemo(page, '/', { context });
  await expect(page.getByText('Hors ligne · 3 à synchroniser')).toBeVisible();
  expect(await comparer(page, '01_accueil')).toBeLessThan(SEUIL);
});

test('01b accueil — filtre en retard', async ({ page, context }) => {
  await ouvrirDemo(page, '/', { context });
  await page.getByRole('button', { name: 'En retard', exact: true }).click();
  expect(await comparer(page, '01b_accueil_retard')).toBeLessThan(SEUIL);
});

test('02 clients', async ({ page, context }) => {
  await ouvrirDemo(page, '/clients', { context });
  await expect(page.getByText('Mbarga Lucie (fille)')).toBeVisible();
  expect(await comparer(page, '02_clients')).toBeLessThan(SEUIL);
});

test('02b clients — recherche', async ({ page, context }) => {
  await ouvrirDemo(page, '/clients', { context });
  await page.getByPlaceholder('Nom ou numéro…').fill('fot');
  await expect(page.getByText('1 client(s)')).toBeVisible();
  expect(await comparer(page, '02b_clients_recherche')).toBeLessThan(SEUIL);
});

test('03 mesures femme', async ({ page, context }) => {
  await ouvrirDemo(page, `/clients/${ABENA}`, { context });
  await expect(page.getByText('Jeu « Robe kaba » · 2 déc. 2026')).toBeVisible();
  expect(await comparer(page, '03_mesures_femme')).toBeLessThan(SEUIL);
});

test('03b mesures homme', async ({ page, context }) => {
  await ouvrirDemo(page, `/clients/${ABENA}`, { context });
  await page.getByRole('button', { name: 'Homme' }).click();
  await expect(page.getByText('Jeu « Costume » · 2 déc. 2026')).toBeVisible();
  expect(await comparer(page, '03b_mesures_homme')).toBeLessThan(SEUIL);
});

async function remplirCommande(page: import('@playwright/test').Page, acompte: string) {
  await page.getByPlaceholder('Ex. robe kaba, pagne wax bleu, manches ballon').fill('Robe kaba, pagne wax bleu, manches ballon');
  await page.getByLabel('Prix total (FCFA)').fill('45000');
  await page.getByLabel('Acompte reçu (FCFA)').fill(acompte);
  await page.locator('textarea').blur();
}

test('04 nouvelle commande', async ({ page, context }) => {
  await ouvrirDemo(page, `/commandes/nouvelle?client=${ABENA}`, { context });
  await remplirCommande(page, '20000');
  await expect(page.getByText('Abena Clarisse')).toBeVisible();
  expect(await comparer(page, '04_nouvelle')).toBeLessThan(SEUIL);
});

test('04b nouvelle commande — acompte', async ({ page, context }) => {
  await ouvrirDemo(page, `/commandes/nouvelle?client=${ABENA}`, { context });
  await remplirCommande(page, '30000');
  await page.getByRole('button', { name: '+14 j' }).click();
  expect(await comparer(page, '04b_nouvelle_acompte')).toBeLessThan(SEUIL);
});

test('05 commande', async ({ page, context }) => {
  await ouvrirDemo(page, `/commandes/${CMD_048}`, { context });
  await expect(page.getByText('Acompte · 2 déc. · espèces')).toBeVisible();
  expect(await comparer(page, '05_commande')).toBeLessThan(SEUIL);
});

test('05b commande — message WhatsApp', async ({ page, context }) => {
  await ouvrirDemo(page, `/commandes/${CMD_048}`, { context });
  await page.getByRole('button', { name: 'Passer à « Retouches »' }).click();
  await expect(page.getByText('votre commande avance', { exact: false })).toBeVisible();
  expect(await comparer(page, '05b_commande_wa')).toBeLessThan(SEUIL);
});

test('05c commande — prête', async ({ page, context }) => {
  await ouvrirDemo(page, `/commandes/${CMD_048}`, { context });
  await page.getByRole('button', { name: 'Passer à « Retouches »' }).click();
  await page.getByRole('button', { name: 'Passer à « Prête »' }).click();
  await expect(page.getByText('Vous pouvez régler ici : [lien]', { exact: false })).toBeVisible();
  expect(await comparer(page, '05c_commande_prete')).toBeLessThan(SEUIL);
});

test('06 caisse', async ({ page, context }) => {
  await ouvrirDemo(page, '/caisse', { context });
  await expect(page.getByText('138 000 F')).toBeVisible();
  expect(await comparer(page, '06_caisse')).toBeLessThan(SEUIL);
});

test('09 abonnement', async ({ page, context }) => {
  await ouvrirDemo(page, '/atelier', { context });
  await expect(page.getByText('Sauvegarde cloud active')).toBeVisible();
  expect(await comparer(page, '09_abonnement')).toBeLessThan(SEUIL);
});

test('09b abonnement — palier Atelier', async ({ page, context }) => {
  await ouvrirDemo(page, '/atelier', { context });
  await page.getByRole('button', { name: /^Atelier Recommandé/ }).click();
  await expect(page.getByText('Payer le palier Atelier')).toBeVisible();
  expect(await comparer(page, '09b_abonnement_atelier')).toBeLessThan(SEUIL);
});

// Page publique (apps/public) : l'atelier de démo est chargé dans le serveur mock, puis un vrai lien est créé.
const MOCK = 'http://localhost:8787';
async function ouvrirLien(page: import('@playwright/test').Page) {
  await page.request.post(`${MOCK}/__reset`);
  await page.request.post(`${MOCK}/__seed`, { data: { aujourdhui: '2026-12-13' } });
  // La commande 048 est passée à « Prête » (état du prototype PaiementClient).
  const r = await page.request.post(`${MOCK}/payment-link`, { headers: { 'x-atelier-id': '0d0a0000-0000-4000-8000-000000000001' }, data: { commande_id: CMD_048 } });
  const { url } = (await r.json()) as { url: string };
  await page.request.post(`${MOCK}/__patch`, { data: { table: 'commande', id: CMD_048, champs: { statut_index: 5 } } });
  await page.goto(url);
  await expect(page.getByText('Solde à régler')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test('08 paiement client', async ({ page }) => {
  await ouvrirLien(page);
  expect(await comparer(page, '08_paiement')).toBeLessThan(SEUIL);
});

test('08b paiement client — MTN MoMo', async ({ page }) => {
  await ouvrirLien(page);
  await page.getByRole('radio', { name: 'MTN MoMo' }).click();
  expect(await comparer(page, '08b_paiement_momo')).toBeLessThan(SEUIL);
});

test('08c paiement client — reçu', async ({ page }) => {
  await ouvrirLien(page);
  await page.getByRole('button', { name: 'Payer 15 000 F' }).click();
  await expect(page.getByText('Paiement reçu')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('0 F — soldée')).toBeVisible();
  expect(await comparer(page, '08c_paiement_ok')).toBeLessThan(SEUIL);
});

test('07 équipe', async ({ page, context }) => {
  await ouvrirDemo(page, '/equipe', { context });
  await expect(page.getByText('Bertrand M.')).toBeVisible();
  expect(await comparer(page, '07_equipe')).toBeLessThan(SEUIL);
});

test('07b équipe — assigner', async ({ page, context }) => {
  await ouvrirDemo(page, '/equipe', { context });
  await page.getByRole('button', { name: 'Assigner « Costume Fotso » à…' }).click();
  expect(await comparer(page, '07b_equipe_assign')).toBeLessThan(SEUIL);
});

test('07c équipe — vue tailleur', async ({ page, context }) => {
  await ouvrirDemo(page, '/equipe', { context });
  await page.getByRole('tab', { name: 'Vue tailleur' }).click();
  await expect(page.getByText('Mes tâches · Bertrand')).toBeVisible();
  expect(await comparer(page, '07c_equipe_tailleur')).toBeLessThan(SEUIL);
});
