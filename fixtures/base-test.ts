import { Page, test as base, expect } from '@playwright/test';

const storage = '.auth/user.json';

export const test = base.extend({
  page: async ({ browser, httpCredentials }, use) => {
    const context = await browser.newContext({ storageState: storage, httpCredentials });
    const page = await context.newPage();
    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    const acceptCookies = page.getByRole('button', { name: /Accepter & Fermer/i });
    if (await acceptCookies.count()) {
      await acceptCookies.click();
      await page.waitForLoadState('networkidle');
    }
    await clearBasket(page);
    await use(page);
    await context.close();
  },
});

export { expect };

async function clearBasket(page: Page) {
  const cartButton = page.getByRole('button', { name: /Voir le panier/ });

  if ((await getCartProductCount(page)) === 0) {
    return;
  }

  await cartButton.click();
  const emptyBasketButton = page.getByRole('button', { name: /Vider tout mon panier/ });
  await emptyBasketButton.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);

  if (await emptyBasketButton.isVisible().catch(() => false)) {
    await emptyBasketButton.click();
    await page
      .getByRole('dialog')
      .filter({ hasText: /vider votre panier/i })
      .getByRole('button', { name: 'Oui' })
      .click();
  } else {
    const maxAttempts = 50;

    for (let attempt = 0; attempt < maxAttempts && (await getCartProductCount(page)) > 0; attempt++) {
      const previousCount = await getCartProductCount(page);
      const removeButton = page
        .getByRole('button', { name: /Remove product|Retirer du panier|Retirer 1 quantité|Supprimer|Réduire la quantité/ })
        .first();
      
      await removeButton.click({ force: true });

      const confirmButton = page.getByRole('dialog').getByRole('button', { name: 'Oui' }).first();
      if (await confirmButton.isVisible().catch(() => false)) {
        await confirmButton.click();
      }

      await expect.poll(async () => getCartProductCount(page), { timeout: 10000 }).toBeLessThan(previousCount);
    }
  }

  await expect.poll(
    async () => getCartProductCount(page),
    { message: 'Expected basket to be empty before starting the test', timeout: 20000 }
  ).toBe(0);

  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 60000 });
}

async function getCartProductCount(page: Page) {
  if (await page.getByText(/^0 produit$/).first().isVisible().catch(() => false)) {
    return 0;
  }

  if (await page.getByText(/Votre panier est vide/i).first().isVisible().catch(() => false)) {
    return 0;
  }

  const cartLabel = await page.getByRole('button', { name: /Voir le panier/ }).innerText().catch(() => '');
  const count = cartLabel.match(/^\s*(\d+)\s*$/m)?.[1] ?? cartLabel.match(/(\d+)\s+produits?/i)?.[1];

  return count ? Number(count) : 0;
}
