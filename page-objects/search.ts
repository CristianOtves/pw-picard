import { Page } from "@playwright/test"


export class Search {

    readonly page: Page

    constructor(page: Page){
        this.page = page
    }

    async performSearch(index: string){
        const searchInput = this.page.getByPlaceholder('Rechercher un produit, une recette...').first()

        await searchInput.fill(index)
        await searchInput.press('Enter')
    }

}
