import { Page } from "@playwright/test"
import { faker } from "@faker-js/faker"

export type RegisterUser = {
    email: string
    firstName: string
    lastName: string
    password: string
    phone: string
}


export class RegisterPage {

    readonly page: Page
    readonly minicartSubtotalSelector = '.pi-Header-subtotal'

    constructor(page: Page){
        this.page = page
    }

    async createAccountCta(){
        await this.page.getByRole('link', {name: 'Je me crée un compte'}).click()
    }

    generateUser(): RegisterUser {
        const firstName = faker.person.firstName()
        const lastName = faker.person.lastName()

        return {
            email: faker.internet.email({ firstName, lastName }).toLowerCase(),
            firstName,
            lastName,
            password: `Pw-${faker.internet.password({ length: 10 })}1!`,
            phone: faker.phone.number({ style: 'national' }),
        }
    }

    async fillEmail(email: string){
        await this.page.getByPlaceholder('Votre adresse email*').fill(email)
    }

    async validerCta(){
        await this.page.getByRole('button', {name: /Aller à l’étape suivante|Valider/i}).click()
        await this.page.getByPlaceholder(/Votre nom/i).waitFor({ state: 'visible' })
    }

    async fillRegistrationDetails(user: RegisterUser){
        await this.page.getByPlaceholder(/Votre nom/i).fill(user.lastName)
        await this.page.getByPlaceholder(/Votre pr[ée]nom/i).fill(user.firstName)
        await this.page.getByPlaceholder(/^Votre mot de passe/i).fill(user.password)
        await this.page.getByPlaceholder(/Confirmation de votre mot de passe/i).fill(user.password)
    }

    async fillRegistrationFormWithFaker(){
        const user = this.generateUser()

        await this.fillEmail(user.email)
        await this.validerCta()
        await this.fillRegistrationDetails(user)

        return user
    }

    async toggleCommunications(){
        await this.page.locator('[for="custom.fid.email"]').click()
        await this.page.locator('[for="custom.fid.sms"]').click()
        await this.page.getByPlaceholder('Téléphone mobile').fill('0612345678')

    }

    async validerUserDetailsCta(){
        await this.page.getByRole('button', {name: 'Valider'}).click()
    }

}
