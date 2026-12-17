import { test, expect, type Page } from '@playwright/test';

async function creerAtelier(page: Page, nom: string) {
  await page.goto('/');
  await page.getByLabel('Nom de l’atelier').fill(nom);
  await page.getByLabel('Votre nom').fill('Ngono Marie');
  await page.getByLabel('Téléphone (WhatsApp)').fill('6 77 00 11 22');
  await page.getByRole('button', { name: 'Créer mon atelier' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
}

async function nouveauClient(page: Page, nom: string, tel: string) {
  await page.getByRole('link', { name: 'Clients' }).click();
  await page.getByRole('link', { name: 'Nouveau client' }).click();
  await page.getByPlaceholder('Ex. Abena Clarisse').fill(nom);
  await page.getByPlaceholder('6 77 12 34 56').fill(tel);
  await page.getByRole('button', { name: 'Femme' }).click();
  await page.getByRole('button', { name: /Créer et prendre les mesures/ }).click();
  await expect(page).toHaveURL(/\/clients\/[0-9a-f-]{36}/);
}

// Scénario de la vidéo de démo : créer Abena → mesures → commande 45 000 / acompte 25 000 → étapes
// (tout hors ligne) → retour du réseau → lien → paiement mock → reste 0 → caisse.
test('scénario de démo complet', async ({ page, context }) => {
  await creerAtelier(page, 'Atelier Démo');
  await context.setOffline(true);

  // P1 hors ligne : client + mensurations
  await nouveauClient(page, 'Abena Clarisse', '6 77 12 34 56');
  await page.getByLabel('Poitrine', { exact: true }).fill('92');
  await page.getByLabel('Taille', { exact: true }).fill('74');
  await page.getByLabel('Hanches', { exact: true }).fill('101');
  await page.getByLabel('Hanches', { exact: true }).blur();
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Sauvegardé sur le téléphone · copie cloud à la prochaine connexion')).toBeVisible();

  // P2 hors ligne : commande + acompte
  await page.getByRole('button', { name: 'Nouvelle commande' }).click();
  await page.getByPlaceholder('Ex. robe kaba, pagne wax bleu, manches ballon').fill('Robe kaba, pagne wax bleu, manches ballon');
  await page.getByLabel('Prix total (FCFA)').fill('45000');
  await page.getByLabel('Acompte reçu (FCFA)').fill('25000');
  await page.getByRole('button', { name: /Créer la commande/ }).click();
  await expect(page.getByRole('heading', { name: 'Robe kaba — Abena Clarisse' })).toBeVisible();
  await expect(page.getByText('N° 2026-001', { exact: false })).toBeVisible();
  await expect(page.getByText('20 000 F', { exact: true })).toBeVisible();

  // P3 hors ligne : étapes jusqu'à « Prête », message WhatsApp pré-rempli
  for (const e of ['Coupe', 'Assemblage', 'Essayage', 'Retouches', 'Prête']) await page.getByRole('button', { name: `Passer à « ${e} »` }).click();
  await expect(page.getByText('Bonjour Mme Abena, bonne nouvelle : votre robe kaba est prête ! Reste à payer : 20 000 F. Vous pouvez régler ici : [lien]. — Atelier Démo')).toBeVisible();
  await page.getByRole('button', { name: 'Lien de paiement' }).click();
  await expect(page.getByText('Pas de réseau', { exact: false })).toBeVisible();

  // Retour du réseau : synchro sans perte, puis P5
  await context.setOffline(false);
  await expect(page.getByText('Pas de réseau', { exact: false })).toBeVisible();
  await expect.poll(async () => ((await (await page.request.get('http://localhost:8787/__dump')).json()) as { tables: { commande: { titre: string }[] } }).tables.commande.some((c) => c.titre === 'Robe kaba'), { timeout: 10_000 }).toBe(true);
  await page.getByRole('button', { name: 'Lien de paiement' }).click();
  const message = page.getByText('Vous pouvez régler ici : http', { exact: false });
  await expect(message).toBeVisible();
  const url = (await message.textContent())!.match(/https?:\/\/\S+?\?t=[\w-]+/)![0];

  const cliente = await context.newPage();
  await cliente.goto(url);
  await expect(cliente.getByText('Commande n° 2026-001 · Mme Abena')).toBeVisible();
  await cliente.getByRole('button', { name: 'Payer 20 000 F' }).click();
  await expect(cliente.getByText('Paiement reçu')).toBeVisible({ timeout: 10_000 });
  await expect(cliente.getByText('45 000 F / 45 000 F')).toBeVisible();

  // Le reste passe à 0 côté atelier, sans saisie ; la caisse l'intègre.
  await expect(page.getByText(/^Solde · .+ · à distance$/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('0 F', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Caisse' }).click();
  await expect(page.getByText('45 000 F').first()).toBeVisible();
  await expect(page.getByText('Reste à recouvrer')).toBeVisible();
});

// P4 hors ligne : encaisser un versement puis le solde, et voir le reste dû.
test('P4 encaisser hors ligne', async ({ page, context }) => {
  await creerAtelier(page, 'Atelier Caisse');
  await context.setOffline(true);
  await nouveauClient(page, 'Nkolo Sandrine', '6 70 55 66 77');
  await page.getByRole('button', { name: 'Nouvelle commande' }).click();
  await page.getByPlaceholder('Ex. robe kaba, pagne wax bleu, manches ballon').fill('Ensemble jupe-top, soie');
  await page.getByLabel('Prix total (FCFA)').fill('30000');
  await page.getByRole('button', { name: /Créer la commande/ }).click();
  await expect(page.getByText('30 000 F', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Encaisser' }).click();
  await page.getByLabel('Montant reçu (F)').fill('10000');
  await page.getByRole('button', { name: 'Enregistrer 10 000 F' }).click();
  await expect(page.getByText(/^Acompte · .+ · espèces$/)).toBeVisible();
  await expect(page.getByText('20 000 F', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Encaisser' }).click();
  await page.getByRole('radio', { name: 'MTN MoMo' }).click();
  await page.getByRole('button', { name: 'Enregistrer 20 000 F' }).click();
  await expect(page.getByText(/^Solde · .+ · MTN MoMo$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Encaisser' })).toBeDisabled();
});
