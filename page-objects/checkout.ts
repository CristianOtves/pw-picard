import { expect, Frame, Page } from "@playwright/test"


export class CheckoutPage {

    readonly page: Page
    private cvvCode = '737'

    constructor(page: Page){
        this.page = page
    }

    async fillCvvCode(cvvCode: string | number = '737'){
        await this.selectCardPaymentMethod()

        this.cvvCode = String(cvvCode)
        await this.enterCvvCode()
        await expect(this.page.getByRole('button', { name: /^Payer/ })).toBeEnabled({ timeout: 10000 })
    }

    private async enterCvvCode(){
        const cvvFrame = await this.getCvvFrame()
        const cvvField = cvvFrame.locator('#payment-cvc')

        await expect(cvvField).toBeVisible()
        await expect(async () => {
            await cvvField.fill('')
            await cvvField.pressSequentially(this.cvvCode)
            await expect(cvvField).toHaveValue(this.cvvCode, { timeout: 3000 })
        }).toPass({ timeout: 10000 })
        await cvvField.blur()
    }

    async selectCardPaymentMethod(){
        const cardPaymentTab = this.page.locator('a[href="#WORLDLINE_DIRECT_CARD-content"]').first()

        await expect(cardPaymentTab).toBeVisible()
        await cardPaymentTab.evaluate((tab: HTMLAnchorElement) => {
            const paymentOption = tab.closest('li, [role="radio"], .nav-item, .payment-method') ?? tab.parentElement
            const radioInput = paymentOption?.querySelector<HTMLInputElement>('input[type="radio"]')

            if (radioInput) {
                radioInput.checked = true
                radioInput.dispatchEvent(new Event('input', { bubbles: true }))
                radioInput.dispatchEvent(new Event('change', { bubbles: true }))
                radioInput.click()
            }

            tab.click()
        })
    }

    private async getCvvFrame(): Promise<Frame> {
        await expect.poll(async () => {
            return Boolean(await this.findCvvFrame())
        }, {
            message: 'Expected payment CVV iframe to be available',
            timeout: 12000
        }).toBeTruthy()

        const cvvFrame = await this.findCvvFrame()

        if (!cvvFrame) {
            throw new Error('Payment CVV iframe was not found')
        }

        return cvvFrame
    }

    private async findCvvFrame(): Promise<Frame | undefined> {
        for (const frame of this.page.frames()) {
            if (await frame.locator('#payment-cvc').count().catch(() => 0)) {
                return frame
            }
        }
    }

    async acceptTc(){
        const tcCheckbox = this.page.locator('#cgvAcceptance')
            .or(this.page.getByRole('checkbox', { name: "J'ai lu et j'accepte les" }))
            .first()

        await expect(tcCheckbox).toBeVisible({ timeout: 10000 })
        await tcCheckbox.check({ force: true })
        await expect(tcCheckbox).toBeChecked()
    }

    async payerCta(){
        const payerButton = this.page.getByRole('button', {name: /^Payer/}).first()

        for (let attempt = 0; attempt < 3; attempt++) {
            await this.enterCvvCode()
            await expect(payerButton).toBeEnabled({ timeout: 10000 })
            await payerButton.scrollIntoViewIfNeeded()
            await payerButton.click()

            const paymentStarted = await this.waitForPaymentToStart()

            if (paymentStarted) {
                return
            }

            if (await payerButton.isEnabled().catch(() => false)) {
                await payerButton.evaluate((button: HTMLButtonElement) => button.click())
                if (await this.waitForPaymentToStart()) {
                    return
                }
            }
        }

        await expect.poll(
            async () => this.hasConfirmationOrLeftPayment(),
            { message: 'Expected payment submission to start', timeout: 15000 }
        ).toBeTruthy()
    }

    private async waitForPaymentToStart(){
        return expect.poll(
            async () => this.hasConfirmationOrLeftPayment(),
            { timeout: 15000 }
        ).toBeTruthy().then(() => true).catch(() => false)
    }

    private async hasConfirmationOrLeftPayment(){
        const confirmationVisible = await this.page.locator('.pi-Confirmation-orderNumber').isVisible().catch(() => false)
        const payerVisible = await this.page.getByRole('button', {name: /^Payer/}).first().isVisible().catch(() => false)

        return confirmationVisible || !payerVisible || /Order-Confirm|Confirmation/i.test(this.page.url())
    }

}
