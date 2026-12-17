import { test, expect } from '@playwright/test';
import { ouvrirDemo } from './helpers';

const MOCK = 'http://localhost:8787';
const CMD_048 = '0dc20000-0000-4000-8000-000000000048';

// P5 : lien de paiement envoyé depuis l'app → la cliente paie sur la page publique →
// webhook (mock) → paiement réconcilié côté serveur → l'app le reçoit en temps réel (SSE).
test('P5 paiement du solde à distance', async ({ page, context }) => {
  await page.request.post(`${MOCK}/__reset`);
  await page.request.post(`${MOCK}/__seed`, { data: { aujourdhui: '2026-12-13' } });
  await ouvrirDemo(page, `/commandes/${CMD_048}`, { context, enLigne: true, sync: true, attente: 0 });

  await page.getByRole('button', { name: 'Lien de paiement' }).click();
  const message = page.getByText('petit rappel : il reste 15 000 F', { exact: false });
  await expect(message).toBeVisible();
  const url = (await message.textContent())!.match(/https?:\/\/\S+?\?t=[\w-]+/)![0];
  expect(url).toContain('/p/ngono/2026-048?t=');
  await expect(page.getByRole('link', { name: 'Envoyer via WhatsApp' })).toHaveAttribute('href', /wa\.me\/237677123456\?text=/);

  const cliente = await context.newPage();
  await cliente.goto(url);
  await expect(cliente.getByText('Solde à régler')).toBeVisible();
  await cliente.getByRole('radio', { name: 'MTN MoMo' }).click();
  await cliente.getByRole('button', { name: 'Payer 15 000 F' }).click();
  await expect(cliente.getByText('Paiement reçu')).toBeVisible({ timeout: 10_000 });
  await expect(cliente.getByText('15 000 F via MTN MoMo', { exact: false })).toBeVisible();

  // Côté atelier, sans recharger : le solde apparaît.
  await expect(page.getByText(/^Solde · .+ · à distance$/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('0 F', { exact: true })).toBeVisible();

  // Un webhook rejoué n'ajoute pas de second paiement.
  const dump = (await (await page.request.get(`${MOCK}/__dump`)).json()) as { tables: { paiement: { a_distance: boolean }[] } };
  expect(dump.tables.paiement.filter((p) => p.a_distance)).toHaveLength(1);
});
