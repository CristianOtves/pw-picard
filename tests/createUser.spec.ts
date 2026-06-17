import { test, expect } from '../fixtures/base-test';
import { Homepage } from '../page-objects/homepage';
import { RegisterPage } from '../page-objects/register-page';

const accountPageUrl = /(?:mon-compte|Account-Show)/;

test('Create new user', async ({ page }) => {
  const hp = new Homepage(page);
  const create = new RegisterPage(page);

  await hp.logoutUser();

  await hp.openLoginRegisterPage();
  await expect(page).toHaveURL(accountPageUrl);

  await create.createAccountCta();
  const user = await create.fillRegistrationFormWithFaker();

  await expect(page.getByPlaceholder('Votre adresse email*')).toHaveValue(user.email);
  await expect(page.getByPlaceholder(/Votre nom/i)).toHaveValue(user.lastName);
  await expect(page.getByPlaceholder(/Votre pr[ée]nom/i)).toHaveValue(user.firstName);
  await expect(page.getByPlaceholder(/Confirmation de votre mot de passe/i)).toHaveValue(user.password);

  await create.toggleCommunications()
  
  await create.validerUserDetailsCta()
  await expect(page).toHaveURL(/registration=true/)
});
