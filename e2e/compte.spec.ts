import { test, expect } from '@playwright/test';

// Compte (mode mock, aucun secret) : premier lancement → création d'atelier en un écran → mode solo → export → palier.
test('créer son atelier, exporter, souscrire un palier', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/compte$/);
  await page.getByLabel('Nom de l’atelier').fill('Atelier Mbida');
  await page.getByLabel('Votre nom').fill('Mbida Jeanne');
  await page.getByLabel('Téléphone (WhatsApp)').fill('6 77 88 99 00');
  await page.getByRole('button', { name: 'Créer mon atelier' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/atelier');
  await expect(page.getByRole('heading', { name: 'Atelier Mbida' })).toBeVisible();
  await expect(page.getByText('Yaoundé · FCFA · 1 utilisateur (mode solo)')).toBeVisible();
  await expect(page.getByText('0 / 20 clients')).toBeVisible();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter mes données' }).click();
  expect((await dl).suggestedFilename()).toMatch(/^Atelier-Mbida-\d{4}-\d{2}-\d{2}\.zip$/);

  // Souscription en mobile money (adaptateur Mock) : le palier s'applique à la confirmation du webhook.
  await page.getByRole('button', { name: /^Atelier Recommandé/ }).click();
  await page.getByRole('button', { name: 'Orange Money' }).click();
  await expect(page.getByText('Demande envoyée au 6 77 88 99 00', { exact: false })).toBeVisible();
  await expect(page.getByText('Palier actuel : Atelier')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('/ 20 clients')).toHaveCount(0);
});
