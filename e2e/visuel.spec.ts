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

export { CMD_048 };
