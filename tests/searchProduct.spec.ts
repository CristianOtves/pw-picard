import { test, expect } from '../fixtures/base-test';
import { Search } from '../page-objects/search';


  test('Search a product', async ({ page }) => {

    const search = new Search(page)

    await search.performSearch('salade')
    await expect(page.getByText(/Produits\s*\(24\)/i)).toBeVisible()

  })