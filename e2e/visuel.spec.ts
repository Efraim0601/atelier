import { test, expect } from '@playwright/test';
import { comparer, ouvrirDemo, SEUIL } from './helpers';

// Régression visuelle : chaque capture de design/captures/ est rejouée avec les données de démo.
// Un échec se corrige dans l'app, jamais en modifiant la capture.

test('01 accueil', async ({ page, context }) => {
  await ouvrirDemo(page, '/');
  await context.setOffline(true);
  await expect(page.getByText('Hors ligne · 3 à synchroniser')).toBeVisible();
  expect(await comparer(page, '01_accueil')).toBeLessThan(SEUIL);
});
