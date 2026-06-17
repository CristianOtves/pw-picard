import { expect, Page } from "@playwright/test"


export class CartPage {

    readonly page: Page

    constructor(page: Page){
        this.page = page
    }

    async changeZipcode(){
        const zipcodeField = this.zipcodeField()
        const localityModal = this.visibleModal()
        const changeZipcodeButton = this.page.locator('#cart-summary-edit-locality')

        for (let attempt = 0; attempt < 3; attempt++) {
            if (await localityModal.isVisible().catch(() => false)) {
                await expect(zipcodeField).toBeVisible({ timeout: 15000 })
                return
            }

            await changeZipcodeButton.waitFor({ state: 'attached', timeout: 10000 })
            await changeZipcodeButton.evaluate((button: HTMLButtonElement) => button.click())

            if (await localityModal.isVisible().catch(() => false)) {
                await expect(zipcodeField).toBeVisible({ timeout: 15000 })
                return
            }

            if (await zipcodeField.isVisible().catch(() => false)) {
                return
            }

            await this.page.waitForTimeout(1000)
        }

        await expect(zipcodeField).toBeVisible({ timeout: 15000 })
    }

    async enterZipcode(zipcode: string | number) {
        const zipcodeValue = String(zipcode)

        if (await this.hasSelectedZipcode(zipcodeValue)) {
            if (await this.hasUnavailableProducts()) {
                throw new Error(`Cart already uses zipcode ${zipcodeValue}, but contains unavailable products`)
            }

            return
        }

        let lastError: unknown

        for (let attempt = 0; attempt < 2; attempt++) {
            if (await this.hasSelectedZipcode(zipcodeValue) && !await this.hasUnavailableProducts()) {
                return
            }

            if (attempt > 0) {
                await this.reloadCart()
                await this.page.waitForTimeout(attempt * 1000)
            }

            try {
                await this.applyZipcode(zipcodeValue)
                await expect.poll(
                    async () => await this.hasSelectedZipcode(zipcodeValue) && !await this.hasUnavailableProducts(),
                    { message: `Expected cart summary to use zipcode ${zipcodeValue} with available products`, timeout: 12000 }
                ).toBeTruthy()
                return
            } catch (error) {
                lastError = error
                await this.reloadCart()
            }
        }

        throw lastError ?? new Error(`Expected cart summary to use zipcode ${zipcodeValue}`)
    }

    private async applyZipcode(zipcodeValue: string) {
        await this.recoverFromStaleModal()
        await this.waitForCartIdle()
        await this.changeZipcode()

        const zipcodeField = this.zipcodeField()

        await expect(zipcodeField).toBeVisible({ timeout: 15000 })
        await zipcodeField.fill('')
        await zipcodeField.pressSequentially(zipcodeValue, { delay: 100 })
        await expect(zipcodeField).toHaveValue(zipcodeValue)

        await this.validateLocality()
        await this.validateService(zipcodeValue)
        await this.waitForCartIdle()
    }

    async validerCta(){
        await this.page.getByRole('button', {name: 'Valider'}).click()
    }

    async validerMonServiceCta(){
        await this.page.getByRole('button', {name: 'Valider mon service'}).click()
    }

    async cartCommanderCta(){
        const commanderButton = this.page.getByRole('button', { name: 'Commander' }).first()

        for (let attempt = 0; attempt < 2; attempt++) {
            await this.page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => undefined)

            if (await this.page.getByRole('button', { name: /^Payer/ }).isVisible({ timeout: 5000 }).catch(() => false)) {
                return
            }

            if (this.isCheckoutUrl()) {
                break
            }

            await this.waitForCartPageReady()
            await this.assertCartCanProceed()
            await this.ensureMinimumOrderAmountReached()
            await this.ensureDeliverySlotSelected()

            if (await this.page.getByRole('button', { name: /^Payer/ }).isVisible({ timeout: 5000 }).catch(() => false)) {
                return
            }

            if (this.isCheckoutUrl()) {
                break
            }

            await expect(commanderButton).toBeEnabled({ timeout: 5000 })
            await commanderButton.click({ force: true, timeout: 5000 }).catch(async () => {
                await commanderButton.dispatchEvent('click', undefined, { timeout: 5000 })
            })

            await Promise.race([
                this.page.waitForURL(/Checkout|Payment/, { timeout: 20000 }).catch(() => undefined),
                this.page.getByRole('button', { name: /^Payer/ }).waitFor({ state: 'visible', timeout: 20000 }).catch(() => undefined)
            ])

            if (await this.page.getByRole('button', { name: /^Payer/ }).isVisible({ timeout: 15000 }).catch(() => false)) {
                return
            }

            if (!await this.isOnCartPage()) {
                break
            }
        }

        await expect(this.page.getByRole('button', { name: /^Payer/ })).toBeVisible({ timeout: 15000 })
    }

    private zipcodeField(){
        return this.page
            .locator('#lad-zip')
            .or(this.page.getByRole('spinbutton', { name: /code postal/i }))
            .or(this.page.getByRole('textbox', { name: /code postal/i }))
            .or(this.page.getByPlaceholder(/code postal/i))
            .or(this.page.locator('input[name*="zip" i], input[id*="zip" i], input[name*="postal" i], input[id*="postal" i]'))
            .first()
    }

    private async validateLocality(){
        const validateLocalityButton = this.visibleModal().getByRole('button', { name: /^(Valider|Valider ma localité)$/ }).first()

        await expect(validateLocalityButton).toBeEnabled({ timeout: 10000 })
        await validateLocalityButton.click()
        await this.waitForCartIdle()
    }

    private async validateService(zipcode: string){
        const modal = this.visibleModal()
        const validateServiceButton = modal.getByRole('button', { name: 'Valider mon service' }).first()

        await validateServiceButton.waitFor({ state: 'visible', timeout: 10000 }).catch(() => undefined)

        if (await validateServiceButton.isVisible().catch(() => false)) {
            await expect(validateServiceButton).toBeEnabled({ timeout: 10000 })
            await validateServiceButton.click()
            await this.waitForCartIdle()
            await expect.poll(
                async () => !await validateServiceButton.isVisible().catch(() => false) || await this.hasSelectedZipcode(zipcode),
                { message: `Expected service modal to apply zipcode ${zipcode}`, timeout: 10000 }
            ).toBeTruthy()
        }
    }

    private async ensureDeliverySlotSelected(){
        for (let attempt = 0; attempt < 3; attempt++) {
            const summaryText = await this.orderSummary().innerText().catch(() => '')

            if (!/Aucun créneau sélectionné|créneau a expiré/i.test(summaryText)) {
                return
            }

            const chooseSlotButton = this.page
                .getByRole('button', { name: /Choisir un nouveau créneau|Choisir un créneau|Modifier le créneau/i })
                .first()

            await expect(chooseSlotButton).toBeEnabled({ timeout: 10000 })
            await chooseSlotButton.click()
            await this.waitForCartIdle()
            await this.selectFirstAvailableDeliverySlot()

            const slotSelected = await expect.poll(
                async () => {
                    const updatedSummaryText = await this.orderSummary().innerText().catch(() => '')
                    return !/Aucun créneau sélectionné|créneau a expiré/i.test(updatedSummaryText)
                },
                { message: 'Expected a delivery slot to be selected before checkout', timeout: 20000 }
            ).toBeTruthy().then(() => true).catch(() => false)

            if (slotSelected) {
                return
            }
        }

        throw new Error('Expected a delivery slot to be selected before checkout')
    }

    private async assertCartCanProceed(){
        if (await this.hasUnavailableProducts()) {
            throw new Error('Cart contains unavailable products; choose an available product before clicking Commander')
        }

        const cartText = await this.page.getByRole('main').innerText().catch(() => '')

        if (/0 produit/i.test(cartText)) {
            throw new Error('Cart is empty; choose an available product before clicking Commander')
        }
    }

    private async ensureMinimumOrderAmountReached(){
        for (let attempt = 0; attempt < 12 && await this.hasMinimumOrderWarning(); attempt++) {
            await this.waitForCartPageReady()

            await expect.poll(
                async () => this.clickFirstCartAddOrIncreaseButton(),
                { message: 'Expected an enabled cart add/increase button', timeout: 10000 }
            ).toBeTruthy()
            await this.waitForCartIdle()
            await this.page.waitForTimeout(1000)
        }

        await expect.poll(
            async () => this.hasMinimumOrderWarning(),
            { message: 'Expected cart minimum order warning to disappear', timeout: 15000 }
        ).toBeFalsy()
    }

    private async hasMinimumOrderWarning(){
        return this.page.evaluate(() => /minimum de \d+\s*€.*commander/i.test(document.body.innerText)).catch(() => true)
    }

    private async clickFirstCartAddOrIncreaseButton(){
        return this.page.evaluate(() => {
            const button = Array.from(document.querySelectorAll('button')).find((candidate) => {
                const label = [
                    candidate.innerText,
                    candidate.getAttribute('aria-label'),
                    candidate.getAttribute('title')
                ].filter(Boolean).join(' ')

                return !candidate.disabled && /Ajouter au panier|Ajouter 1 quantité|Augmenter la quantité/i.test(label)
            })

            if (!button) {
                return false
            }

            button.click()
            return true
        }).catch(() => false)
    }

    private async waitForCartPageReady(){
        await this.page.waitForLoadState('domcontentloaded', { timeout: 30000 }).catch(() => undefined)
        await this.page.waitForLoadState('load', { timeout: 30000 }).catch(() => undefined)
        await this.waitForCartIdle()
    }

    private async selectFirstAvailableDeliverySlot(){
        const modal = this.visibleModal()

        await expect(modal).toBeVisible({ timeout: 10000 })

        const slotRadio = modal
            .getByRole('radio', { name: /entre|[0-2]?\d\s*[hH]\s*(?:et|-|à)/i })
            .filter({ hasNotText: /complet|indisponible/i })
            .first()

        if (await slotRadio.isVisible().catch(() => false)) {
            await slotRadio.check({ force: true })
        }

        const validateButton = modal
            .getByRole('button', { name: /^(Valider|Confirmer|Choisir ce créneau|Sélectionner ce créneau)$/i })
            .first()

        await expect(validateButton).toBeEnabled({ timeout: 10000 })
        await validateButton.click()
        await modal.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => undefined)

        await this.waitForCartIdle()
    }

    private async recoverFromStaleModal(){
        if (!await this.visibleModal().isVisible().catch(() => false)) {
            return
        }

        await this.reloadCart()
    }

    private async reloadCart(){
        await this.page.goto('/on/demandware.store/Sites-picard-Site/fr_FR/Cart-Show', {
            waitUntil: 'domcontentloaded',
            timeout: 30000
        })
        await this.waitForCartIdle()
    }

    private async waitForCartIdle(){
        await this.page
            .getByText(/Chargement .* en cours/i)
            .first()
            .waitFor({ state: 'hidden', timeout: 8000 })
            .catch(() => undefined)
    }

    private visibleModal(){
        return this.page.locator('.pi-ModalLayer--visible')
    }

    private async hasSelectedZipcode(zipcode: string){
        const summaryText = await this.orderSummary().innerText().catch(() => '')

        return summaryText.includes(zipcode)
    }

    private async hasUnavailableProducts(){
        return this.page
            .getByText(/Certains produits de votre panier sont indisponibles|indisponible/i)
            .first()
            .isVisible()
            .catch(() => false)
    }

    private orderSummary(){
        return this.page.getByRole('region', { name: 'Récapitulatif de la commande' })
    }

    private async isOnCartPage(){
        return !this.isCheckoutUrl() && (/Cart-Show/i.test(this.page.url()) || await this.page.getByRole('heading', { name: 'Mon panier' }).isVisible().catch(() => false))
    }

    private isCheckoutUrl(){
        return /Checkout|Payment/i.test(this.page.url())
    }

}
