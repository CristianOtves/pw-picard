import { expect, Frame, Locator, Page } from "@playwright/test"


export class CheckoutPage {

    readonly page: Page
    private cvvCode = '737'

    constructor(page: Page){
        this.page = page
    }

    async fillCvvCode(cvvCode: string | number = '737'){
        await this.selectCardPaymentMethod()

        this.cvvCode = String(cvvCode)
        await this.enterCvvCode({ required: false })
        await expect(this.page.getByRole('button', { name: /^Payer/ })).toBeVisible({ timeout: 10000 })
    }

    private async enterCvvCode({ required = true } = {}){
        const cvvFrame = await this.getCvvFrame(required)

        if (!cvvFrame) {
            return false
        }

        const cvvField = cvvFrame.locator('#payment-cvc')

        await expect(cvvField).toBeVisible()
        await expect(async () => {
            await cvvField.fill('')
            await cvvField.pressSequentially(this.cvvCode)
            await expect(cvvField).toHaveValue(this.cvvCode, { timeout: 3000 })
        }).toPass({ timeout: 10000 })
        await cvvField.blur()

        return true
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

    private async getCvvFrame(required = true): Promise<Frame | undefined> {
        const frameFound = await expect.poll(async () => {
            return Boolean(await this.findCvvFrame())
        }, {
            message: 'Expected payment CVV iframe to be available',
            timeout: required ? 12000 : 5000
        }).toBeTruthy().then(() => true).catch(() => false)

        if (!frameFound && !required) {
            return undefined
        }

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

        await expect.poll(async () => {
            if (await tcCheckbox.isChecked().catch(() => false)) {
                return true
            }

            await tcCheckbox.evaluate((checkbox: HTMLInputElement) => {
                checkbox.checked = true
                checkbox.setAttribute('checked', 'checked')
                checkbox.dispatchEvent(new Event('input', { bubbles: true }))
                checkbox.dispatchEvent(new Event('change', { bubbles: true }))
                checkbox.dispatchEvent(new Event('blur', { bubbles: true }))
            })

            return tcCheckbox.isChecked().catch(() => false)
        }, {
            message: 'Expected terms and conditions checkbox to be checked',
            timeout: 10000
        }).toBeTruthy()
    }

    async payerCta(){
        const payerButton = this.page.getByRole('button', {name: /^Payer/}).first()

        for (let attempt = 0; attempt < 3; attempt++) {
            if (this.isConfirmationPage()) {
                return
            }

            await this.enterCvvCode({ required: false })

            const paymentState = await this.waitForPayerButtonOrSubmission(payerButton)

            if (paymentState === 'submitted') {
                return
            }

            await payerButton.evaluate((button: HTMLButtonElement) => button.click())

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

    async payerCtaAndGetOrderId(){
        const payerButton = this.page.getByRole('button', { name: /^Payer/ }).first()

        for (let attempt = 0; attempt < 3; attempt++) {
            const existingOrderId = await this.displayedOrderId()

            if (existingOrderId) {
                return existingOrderId
            }

            await this.enterCvvCode({ required: false })

            let paymentState = ''

            await expect.poll(async () => {
                const orderId = await this.displayedOrderId()

                if (orderId) {
                    paymentState = orderId
                    return orderId
                }

                paymentState = await payerButton.isEnabled().catch(() => false) ? 'ready-to-pay' : ''
                return paymentState
            }, {
                message: 'Expected payer button to become enabled or an order id to be displayed',
                timeout: 30000
            }).not.toBe('')

            if (/[A-Z]{4}\d{6}/.test(paymentState)) {
                return paymentState
            }

            await payerButton.evaluate((button: HTMLButtonElement) => button.click())

            const submittedOrderId = await this.waitForDisplayedOrderId(90000)

            if (submittedOrderId) {
                return submittedOrderId
            }
        }

        return await this.waitForDisplayedOrderId(30000)
    }

    private async waitForPaymentToStart(){
        return expect.poll(
            async () => this.hasConfirmationOrLeftPayment(),
            { timeout: 15000 }
        ).toBeTruthy().then(() => true).catch(() => false)
    }

    private async waitForPayerButtonOrSubmission(payerButton: Locator){
        let paymentState: 'enabled' | 'submitted' | 'waiting' = 'waiting'

        await expect.poll(
            async () => {
                if (await this.hasConfirmationOrLeftPayment()) {
                    paymentState = 'submitted'
                    return paymentState
                }

                if (await payerButton.isEnabled().catch(() => false)) {
                    paymentState = 'enabled'
                    return paymentState
                }

                paymentState = 'waiting'
                return paymentState
            },
            { message: 'Expected payer button to become enabled or payment submission to complete', timeout: 15000 }
        ).not.toBe('waiting')

        return paymentState
    }

    private async hasConfirmationOrLeftPayment(){
        if (this.isConfirmationPage()) {
            return true
        }

        const confirmationHeadingVisible = await this.page
            .getByRole('heading', { name: /Confirmation de votre commande/i })
            .isVisible()
            .catch(() => false)

        if (confirmationHeadingVisible) {
            return true
        }

        const confirmationVisible = await this.page
            .locator('.pi-Confirmation-orderNumber')
            .or(this.page.getByText(/Commande\s*N[°º]\s*[A-Z0-9]+/))
            .first()
            .isVisible()
            .catch(() => false)

        if (confirmationVisible) {
            return true
        }

        const pageText = await this.page.locator('body').innerText({ timeout: 1000 }).catch(() => '')

        return /Confirmation de votre commande/i.test(pageText)
            || /Commande\s*N[°º]\s*[A-Z0-9]+/i.test(pageText)
    }

    isConfirmationPage(){
        return this.isConfirmationUrl(this.page.url())
    }

    orderIdFromUrl(){
        return new URL(this.page.url()).searchParams.get('orderID')
    }

    async waitForDisplayedOrderId(timeout = 45000){
        let orderId = ''

        await expect.poll(async () => {
            orderId = await this.displayedOrderId()
            return orderId
        }, {
            message: 'Expected an order id to be displayed on the confirmation page',
            timeout
        }).toMatch(/[A-Z]{4}\d{6}/)

        return orderId
    }

    private async displayedOrderId(){
        const urlOrderId = this.orderIdFromUrl()?.match(/[A-Z]{4}\d{6}/)?.[0]

        if (urlOrderId) {
            return urlOrderId
        }

        const orderNumberText = await this.orderNumber().innerText({ timeout: 1000 }).catch(() => '')
        const locatorOrderId = orderNumberText.match(/[A-Z]{4}\d{6}/)?.[0]

        if (locatorOrderId) {
            return locatorOrderId
        }

        const bodyText = await this.page.locator('body').innerText({ timeout: 1000 }).catch(() => '')

        return bodyText.match(/[A-Z]{4}\d{6}/)?.[0] ?? ''
    }

    private orderNumber(){
        return this.page.locator('.pi-Confirmation-orderNumber')
            .or(this.page.getByText(/Commande\s*N[°º]\s*[A-Z0-9]+/))
            .first()
    }

    private isConfirmationUrl(url: string){
        return /COSummary-ShowConfirmationPage|Order-Confirm|Confirmation/i.test(url)
    }

}
