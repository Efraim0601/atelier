import { test, expect } from '@playwright/test';
import { DATE_PROTO } from './helpers';

const CMD_048 = '0dc20000-0000-4000-8000-000000000048';

// P6 : un tailleur voit ses tâches et fait avancer une étape, sans accès à la caisse ni aux montants.
test('P6 vue membre et permissions', async ({ page, context }) => {
  await page.clock.setFixedTime(DATE_PROTO);
  await page.goto('/?demo=1&attente=0&nosync=1&role=membre');
  await context.setOffline(true);
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(nav.getByRole('link')).toHaveText(['Commandes', 'Clients', 'Mes tâches']);

  await nav.getByRole('link', { name: 'Mes tâches' }).click();
  await expect(page.getByText('Mes tâches · Bertrand')).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
  const carte = page.locator('div', { hasText: /^Robe kaba — Abena C\./ }).first();
  await expect(carte).toBeVisible();
  await page.getByRole('button', { name: 'Étape terminée ✓' }).first().click();
  await expect(page.getByText('Retouches · pagne wax bleu')).toBeVisible();

  // Pas de montants dans le détail, et la caisse redirige vers l'accueil.
  await page.evaluate((id) => {
    history.pushState(null, '', `/commandes/${id}`);
    dispatchEvent(new PopStateEvent('popstate'));
  }, CMD_048);
  await expect(page.getByText('Avancement')).toBeVisible();
  await expect(page.getByText('Reste à payer')).toHaveCount(0);
  await page.evaluate(() => {
    history.pushState(null, '', '/caisse');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page).toHaveURL(/\/$/);
});

// Patron : assigner la commande en retard depuis l'écran Équipe.
test('assigner une commande à un membre', async ({ page, context }) => {
  await page.clock.setFixedTime(DATE_PROTO);
  await page.goto('/?demo=1&attente=0&nosync=1');
  await context.setOffline(true);
  await page.evaluate(() => {
    history.pushState(null, '', '/equipe');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.getByRole('button', { name: 'Assigner « Costume Fotso » à…' }).click();
  await page.getByRole('button', { name: /Aïcha D\./ }).click();
  await expect(page.getByText('Costume Fotso · Coupe')).toBeVisible();
  await expect(page.getByText('Tailleuse · 2 tâches en cours')).toBeVisible();
});
