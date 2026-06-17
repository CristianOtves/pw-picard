import { Page } from "@playwright/test"

const accountPageUrl = /(?:mon-compte|Account-Show)/;

export class Homepage {
    readonly page: Page

    constructor(page: Page){
        this.page = page
    }

    async openPlp(){
        await this.page.locator('a[data-link-label="Promotions"]').click();
    }

    async openLoginRegisterPage(){
        await this.page.getByRole('button', { name: /^Mon compte$/ }).click();
        await this.page.waitForURL(accountPageUrl);
    }

    async logoutUser(){
        await this.page.goto('/on/demandware.store/Sites-picard-Site/fr_FR/Login-Logout', { waitUntil: 'domcontentloaded' })
        await this.page.getByRole('button', { name: /^Mon compte$/ }).waitFor({ state: 'visible', timeout: 10000 })
    }


}
