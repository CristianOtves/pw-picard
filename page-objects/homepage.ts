import { Page } from "@playwright/test"


export class Homepage {

    readonly page: Page

    constructor(page: Page){
        this.page = page
    }

    async openPlp(){
        await this.page.locator('a[data-link-label="Promotions"]').click();
    }
    

}