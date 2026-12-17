import { test, expect } from '@playwright/test';
import { ouvrirDemo } from './helpers';

const ABENA = '0dc10000-0000-4000-8000-000000000001';
const CMD_048 = '0dc20000-0000-4000-8000-000000000048';

// P2 : nouvelle commande hors ligne → détail avec confirmation WhatsApp pré-remplie.
test('P2 créer une commande hors ligne', async ({ page, context }) => {
  await ouvrirDemo(page, `/commandes/nouvelle?client=${ABENA}`, { context });
  await page.getByPlaceholder('Ex. robe kaba, pagne wax bleu, manches ballon').fill('Boubou, bazin blanc');
  await page.getByLabel('Prix total (FCFA)').fill('30000');
  await page.getByLabel('Acompte reçu (FCFA)').fill('10000');
  await page.getByRole('button', { name: /Créer la commande/ }).click();
  await expect(page).toHaveURL(/\/commandes\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Boubou — Abena Clarisse' })).toBeVisible();
  await expect(page.getByText(/N° 2026-\d{3}/)).toBeVisible();
  await expect(page.getByText('votre commande (boubou) est bien enregistrée', { exact: false })).toBeVisible();
  await expect(page.getByText('Reste à payer : 20 000 F', { exact: false })).toBeVisible();
  const wa = page.getByRole('link', { name: 'Envoyer via WhatsApp' });
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/237\d+\?text=/);
});

// P3 : encaissement puis retour arrière confirmé.
test('P3 encaisser et revenir à une étape', async ({ page, context }) => {
  await ouvrirDemo(page, `/commandes/${CMD_048}`, { context });
  await page.getByRole('button', { name: 'Encaisser' }).click();
  await page.getByRole('radio', { name: 'Orange Money' }).click();
  await page.getByRole('button', { name: /Enregistrer 15 000 F/ }).click();
  await expect(page.getByText('Solde · 13 déc. · Orange Money')).toBeVisible();
  await expect(page.getByText('0 F', { exact: true })).toBeVisible();

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Coupe' }).click();
  await expect(page.getByRole('button', { name: 'Passer à « Assemblage »' })).toBeVisible();
});
