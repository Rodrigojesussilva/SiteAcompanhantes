import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.locator('.profile-card').first().waitFor()
})

for (const route of ['inicio', 'detalhe', 'cidades', 'anunciar', 'seguranca', 'entrar']) {
  test(`visual ${route}`, async ({ page }) => {
    if (route === 'detalhe') await page.getByRole('button', { name: 'Abrir perfil de Luna' }).click()
    if (route !== 'inicio' && route !== 'detalhe') {
      if (!(await page.locator('.nav').isVisible())) await page.getByRole('button', { name: /Abrir navega/ }).click({ force: true })
      await page.locator(`.nav a[href="#${route}"]`).click()
    }
    await expect(page).toHaveScreenshot(`${route}.png`, { fullPage: true, animations: 'disabled', timeout: 20000 })
  })
}
