import { test, expect, type Page } from '@playwright/test';
import { ouvrirDemo } from './helpers';

const ABENA = '0dc10000-0000-4000-8000-000000000001';
const CMD_048 = '0dc20000-0000-4000-8000-000000000048';

const lire = (p: Page, table: string) =>
  p.evaluate(
    (t) =>
      new Promise<Record<string, unknown>[]>((ok) => {
        const o = indexedDB.open('atelier');
        o.onsuccess = () => {
          const g = o.result.transaction(t).objectStore(t).getAll();
          g.onsuccess = () => {
            o.result.close();
            ok(g.result);
          };
        };
      }),
    table,
  );
const accepter = (p: Page) => p.on('dialog', (d) => void d.accept());

test('encaisser : montant plafonné, double appui sans doublon', async ({ page }) => {
  await ouvrirDemo(page, `/commandes/${CMD_048}`);
  const avant = (await lire(page, 'paiement')).length;
  await page.getByRole('button', { name: 'Encaisser' }).click();
  await page.getByLabel('Montant reçu (F)').fill('9000000');
  await expect(page.getByText('Le montant dépasse le reste à payer (15 000 F).')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Enregistrer/ })).toBeDisabled();
  await page.getByLabel('Montant reçu (F)').fill('1000');
  await page.getByRole('button', { name: 'Enregistrer 1 000 F' }).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(page.getByText('14 000 F', { exact: true })).toBeVisible();
  expect((await lire(page, 'paiement')).length).toBe(avant + 1);
});

test('corriger puis supprimer une commande', async ({ page }) => {
  accepter(page);
  await ouvrirDemo(page, `/commandes/${CMD_048}`);
  await page.getByRole('button', { name: 'Modifier la commande' }).click();
  const f = page.getByRole('dialog', { name: 'Modifier la commande' });
  await f.getByLabel('Prix (F)').fill('10000');
  await f.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(f.getByRole('alert')).toContainText('30 000 F déjà reçus');
  await f.getByLabel('Prix (F)').fill('50000');
  await f.getByLabel('Modèle / description').fill('Robe longue, bazin');
  await f.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(page.getByRole('heading', { name: 'Robe longue — Abena Clarisse' })).toBeVisible();
  await expect(page.getByText('20 000 F', { exact: true }).last()).toBeVisible();

  await page.getByRole('button', { name: 'Modifier la commande' }).click();
  await f.getByRole('button', { name: 'Supprimer la commande' }).click();
  await expect(f.getByRole('alert')).toContainText('Des paiements sont enregistrés');
  await f.getByRole('button', { name: 'Supprimer le paiement de 20 000 F' }).click();
  await f.getByRole('button', { name: 'Supprimer le paiement de 10 000 F' }).click();
  await expect(f.getByText('Paiements enregistrés')).toHaveCount(0);
  await f.getByRole('button', { name: 'Supprimer la commande' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('Robe longue')).toHaveCount(0);
});

test('modifier un client ; suppression refusée s’il a des commandes', async ({ page }) => {
  await ouvrirDemo(page, `/clients/${ABENA}`);
  await page.getByRole('button', { name: 'Modifier le client' }).click();
  const f = page.getByRole('dialog', { name: 'Modifier le client' });
  await f.getByRole('button', { name: 'Supprimer le client' }).click();
  await expect(f.getByRole('alert')).toContainText('commande');
  await f.getByLabel('Téléphone (WhatsApp)').fill('123');
  await f.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(f.getByRole('alert')).toContainText('Numéro invalide');
  await f.getByLabel('Téléphone (WhatsApp)').fill('6 11 22 33 44');
  await f.getByLabel('Nom').fill('Abena Claire');
  await f.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(page.getByRole('heading', { name: 'Abena Claire' })).toBeVisible();
  await expect(page.getByText('6 11 22 33 44', { exact: false })).toBeVisible();
});

test('quitter la démo, y compris depuis une invitation ; numéro de l’atelier modifiable', async ({ page }) => {
  accepter(page);
  await ouvrirDemo(page, '/atelier');
  await page.getByRole('button', { name: 'Modifier l’atelier' }).click();
  const f = page.getByRole('dialog', { name: 'Modifier l’atelier' });
  await f.getByLabel('Téléphone (Mobile Money et WhatsApp)').fill('6 99 00 11 22');
  await f.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(f).toHaveCount(0);
  expect((await lire(page, 'atelier'))[0]!.telephone).toBe('+237699001122');
  await page.getByRole('button', { name: 'Quitter la démonstration' }).click();
  await expect(page.getByRole('heading', { name: 'Créer mon atelier' })).toBeVisible();
  expect(await lire(page, 'commande')).toHaveLength(0);

  await ouvrirDemo(page);
  await page.goto(`/compte?invitation=${ABENA}`);
  await page.getByRole('button', { name: 'Quitter la démonstration et rejoindre' }).click();
  await expect(page).toHaveURL(/invitation=/);
  await expect(page.getByRole('heading', { name: 'Rejoindre un atelier' })).toBeVisible();
  await expect(page.getByText('Ce téléphone utilise déjà')).toHaveCount(0);
});

test('un lien de démo n’efface pas un vrai atelier', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Nom de l’atelier').fill('Atelier Réel');
  await page.getByRole('button', { name: 'Créer mon atelier' }).click();
  await expect(page.getByRole('heading', { name: 'Atelier Réel' })).toBeVisible();
  await page.goto('/?demo=1');
  await expect(page.getByRole('heading', { name: 'Atelier Réel' })).toBeVisible();
});

test('saisies refusées ou conservées', async ({ page }) => {
  await ouvrirDemo(page, `/commandes/nouvelle?client=${ABENA}`);
  await page.getByPlaceholder(/^Ex. robe/).fill('Robe longue');
  await page.getByLabel('Prix total (FCFA)').fill('10000');
  await page.getByRole('button', { name: 'Choisir…' }).click();
  await page.getByLabel('Choisir la date de remise').fill('2020-01-01');
  await page.getByRole('button', { name: /Créer la commande/ }).click();
  await expect(page.getByRole('alert')).toHaveText('La date de remise est déjà passée.');
  await page.getByRole('link', { name: 'Changer' }).click();
  await page.getByText('Fotso Patrick').click();
  await expect(page.getByPlaceholder(/^Ex. robe/)).toHaveValue('Robe longue');

  await ouvrirDemo(page, `/clients/${ABENA}`);
  const poitrine = page.getByLabel('Poitrine', { exact: true });
  await expect(poitrine).not.toHaveValue('');
  const avant = await poitrine.inputValue();
  await poitrine.fill('99999');
  await poitrine.blur();
  await expect(page.getByRole('alert')).toHaveText('Entre 1 et 300 cm');
  await expect(page.getByRole('textbox', { name: /^Poitrine/ })).toHaveValue(avant);

  await ouvrirDemo(page, '/commandes/00000000-0000-4000-8000-00000000dead');
  await expect(page.getByText('Commande introuvable.')).toBeVisible();
});

test('sans lien, « [lien] » n’est pas envoyé au client', async ({ page }) => {
  await ouvrirDemo(page, `/commandes/${CMD_048}`);
  await page.getByRole('button', { name: 'Passer à « Retouches »' }).click();
  await page.getByRole('button', { name: 'Passer à « Prête »' }).click();
  await expect(page.getByText('est prête !', { exact: false })).toBeVisible();
  const href = decodeURIComponent((await page.getByRole('link', { name: 'Envoyer via WhatsApp' }).getAttribute('href'))!);
  expect(href).toContain('Reste à payer : 15 000 F. — Atelier Ngono');
  expect(href).not.toContain('[lien]');
});
