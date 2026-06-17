import { test, expect } from '../fixtures/base-test';
import { appendFileSync } from 'fs';
import { CartPage } from '../page-objects/cart';
import { CheckoutPage } from '../page-objects/checkout';
import { Homepage } from '../page-objects/homepage';
import { ProductsListingPage } from '../page-objects/plp-page';

test.describe('Place order flows', () => {

  test.setTimeout(180000);

  test('Place order with home delivery', async ({ page }) => {
    const hp = new Homepage(page)
    const plp = new ProductsListingPage(page)
    const cart = new CartPage(page)
    const checkout = new CheckoutPage(page)

    await hp.openPlp()
    await expect(page).toHaveURL(/promotions/)
    
    await plp.addFirstProductToCart();
    await page.goto('/on/demandware.store/Sites-picard-Site/fr_FR/Cart-Show', { waitUntil: 'load', timeout: 60000 })
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => undefined)
    await expect(page).toHaveURL(/Cart-Show/)

    await cart.enterZipcode('75017') // 33340 75017 92130 84000
    
    await cart.cartCommanderCta()
    await expect(page.getByRole('button', {name: /^Payer/})).toBeVisible({ timeout: 15000 })
    
    await checkout.selectCardPaymentMethod()
    await checkout.fillCvvCode()
    await checkout.acceptTc()
    const orderId = await checkout.payerCtaAndGetOrderId()
    appendFileSync('order-numbers.txt', `${orderId}\n`)
    console.log(orderId)
    return

  });

})
