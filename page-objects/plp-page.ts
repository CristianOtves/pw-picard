import { expect, Page } from "@playwright/test"


export class ProductsListingPage {

    readonly page: Page
    readonly minicartSubtotalSelector = '.pi-Header-subtotal'

    constructor(page: Page){
        this.page = page
    }

     async openPdp(index: number){
        const plpTile = this.page.locator('.pi-product-grid-container').getByRole('link', { name: /^Découvrir / }).nth(index)

        await Promise.all([
            this.page.waitForURL(/\/produits\//),
            plpTile.click()
        ])

    }

    async addFirstProductToCart(){
        await this.waitForProductListReady()
        await this.closeDeliveryMethodPopupIfVisible()

        const firstProductName = await this.getFirstProductName()
        let cartProductCount = await this.getCartProductCount()
        let attempts = 0
        const maxAttempts = 5

        while (cartProductCount < 1 && attempts < maxAttempts) {
            const previousCount = cartProductCount

            attempts++
            await this.addProductAndWaitForMinicartIncrease(firstProductName, previousCount, attempts)
            cartProductCount = await this.getCartProductCount()
        }

        expect(cartProductCount).toBeGreaterThanOrEqual(1)
    }

    private async addProductAndWaitForMinicartIncrease(productName: string, previousCount: number, attempt: number){
        for (let retry = 0; retry < 3; retry++) {
            await this.waitForProductListReady()
            await this.closeDeliveryMethodPopupIfVisible(1000)
            await this.addProductToCart(productName)

            const deliveryMethodPopupWasClosed = await this.closeDeliveryMethodPopupIfVisible(5000)

            if (deliveryMethodPopupWasClosed) {
                await this.waitForProductListReady()
                await this.addProductToCart(productName)
            }

            await this.waitForProductListReady()

            const cartUpdated = await expect.poll(
                async () => {
                    const count = await this.getCartProductCount()

                    return count > previousCount
                },
                {
                    message: `Expected minicart to update after adding the first PLP product ${attempt} time(s)`,
                    timeout: 12000
                }
            ).toBeTruthy().then(() => true).catch(() => false)

            if (cartUpdated) {
                return
            }
        }

        await expect.poll(
            async () => {
                const count = await this.getCartProductCount()

                return count > previousCount
            },
            {
                message: `Expected minicart to update after adding the first PLP product ${attempt} time(s)`,
                timeout: 8000
            }
        ).toBeTruthy()
    }

    private async getFirstProductName(){
        return this.page
            .locator('.pi-product-grid-container')
            .getByRole('link', { name: /^Découvrir / })
            .first()
            .getByRole('heading')
            .first()
            .innerText()
    }

    private async addProductToCart(productName: string){
        const addToCartButton = this.page.getByRole('button', { name: new RegExp(`^Ajouter au panier ${this.escapeRegExp(productName)}`) }).first()

        if (await addToCartButton.isVisible().catch(() => false)) {
            await expect(addToCartButton).toBeEnabled({ timeout: 10000 })
            await addToCartButton.click()
            return
        }

        const increaseQuantityButton = this.page.getByRole('button', { name: new RegExp(`^Augmenter la quantité de ${this.escapeRegExp(productName)}`) }).first()

        await expect(increaseQuantityButton).toBeEnabled({ timeout: 10000 })
        await increaseQuantityButton.click()
    }

    private async getMinicartAmount(){
        const subtotalTexts = await this.page.locator(this.minicartSubtotalSelector).allInnerTexts()
        const subtotalText = subtotalTexts.find(text => this.parseEuroAmount(text) > 0)
            ?? await this.page.getByRole('button', { name: /Voir le panier/ }).innerText().catch(() => '0')

        return this.parseEuroAmount(subtotalText)
    }

    private async getCartProductCount(){
        const cartLabel = await this.page.getByRole('button', { name: /Voir le panier/ }).innerText().catch(() => '')
        const count = cartLabel.match(/^\s*(\d+)\s*$/m)?.[1] ?? cartLabel.match(/(\d+)\s+produits?/i)?.[1]

        return count ? Number(count) : 0
    }

    private parseEuroAmount(value: string){
        const amount = value.match(/(\d+(?:[,.]\d+)?)\s*€/)?.[1]

        return amount ? Number(amount.replace(',', '.')) : 0
    }

    private escapeRegExp(value: string){
        return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }

    private async waitForProductListReady(){
        await this.page
            .getByText(/Vérification des modes de livraison en cours|Chargement .* en cours/i)
            .first()
            .waitFor({ state: 'hidden', timeout: 8000 })
            .catch(() => undefined)

        await expect(this.page.locator('.pi-product-grid-container')).toBeVisible({ timeout: 10000 })
    }

    async openMinicart(){
        await this.page.getByRole('button', { name: /Voir le panier/ }).click()
    }

    async minicartCommanderCta(){
        const commanderButton = this.page.getByRole('button', { name: 'Commander' }).first()

        await expect(commanderButton).toBeEnabled({ timeout: 10000 })
        await commanderButton.evaluate((button: HTMLButtonElement | HTMLAnchorElement) => button.click())
        await this.page.waitForURL(/Cart-Show/, { timeout: 30000 })
        await this.page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => undefined)
    }

    private async closeDeliveryMethodPopupIfVisible(timeout: number = 1000){
        const serviceDialog = this.page
            .getByRole('dialog')
            .filter({ hasText: /Services disponibles|Livraison à domicile|Click & Collect/i })
            .first()

        await serviceDialog.waitFor({ state: 'visible', timeout }).catch(() => undefined)

        if (!await serviceDialog.isVisible().catch(() => false)) {
            return false
        }

        const validateServiceButton = serviceDialog.getByRole('button', { name: 'Valider mon service' }).first()
        const chooseLaterButton = serviceDialog.getByRole('button', { name: 'Choisir plus tard' }).first()
        const closeButton = serviceDialog.getByRole('button', { name: /Fermer la modale/i }).first()

        if (await validateServiceButton.isVisible().catch(() => false)) {
            await expect(validateServiceButton).toBeEnabled({ timeout: 10000 })
            await validateServiceButton.click()
            await expect(serviceDialog).toBeHidden({ timeout: 10000 })
            return true
        }

        if (await chooseLaterButton.isVisible().catch(() => false)) {
            await chooseLaterButton.click()
            await expect(serviceDialog).toBeHidden({ timeout: 10000 })
            return true
        }

        await closeButton.click()
        await expect(serviceDialog).toBeHidden({ timeout: 10000 })
        return true
    }
    

}
