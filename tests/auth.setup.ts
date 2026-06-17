import { test as setup } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';
import { mkdirSync, existsSync } from 'fs';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const authFile = path.resolve(__dirname, '../.auth/user.json');
const baseURL = process.env.BASE_URL ?? 'https://w2cstag.picard.fr/';
const email = process.env.LOGIN_EMAIL;
const password = process.env.LOGIN_PASSWORD;
const accountPageUrl = /(?:mon-compte|Account-Show)/;

if (!email || !password) {
  throw new Error('Missing LOGIN_EMAIL or LOGIN_PASSWORD in .env');
}

setup('Open homepage, accept cookies and login', async ({ browser }) => {
  setup.setTimeout(60000);

  const authDir = path.dirname(authFile);
  if (!existsSync(authDir)) {
    mkdirSync(authDir, { recursive: true });
  }

  const context = await browser.newContext({
    baseURL,
    httpCredentials: {
      username: 'storefront',
      password: 'recettesecure',
    },
  });

  const page = await context.newPage();
  await page.goto('/');

  const acceptCookies = page.getByRole('button', { name: /Accepter & Fermer/i });
  if (await acceptCookies.count()) {
    await acceptCookies.click();
  }

  await page.getByRole('button', { name: 'Mon compte' }).click();
  await page.waitForURL(accountPageUrl);

  await page.getByPlaceholder('Votre adresse email').fill(email);
  await page.getByPlaceholder('Votre mot de passe').fill(password);
  await page.getByRole('button', { name: 'Je me connecte' }).click();
  await page.waitForLoadState('load');

  await page.context().storageState({ path: authFile });
  await context.close();
});
