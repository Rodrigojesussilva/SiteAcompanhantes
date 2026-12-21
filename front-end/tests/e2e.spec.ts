import { test, expect } from '@playwright/test'

async function ensureNavigationOpen(page: import('@playwright/test').Page) {
  const navigation = page.locator('.nav')
  if (!(await navigation.isVisible())) await page.getByRole('button', { name: /Abrir navega/ }).click({ force: true })
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Uma boa hist/i })).toBeVisible()
})

test('01 the demo opens directly and explains it is for adults', async ({ page }) => {
  await expect(page.getByText(/destinado exclusivamente a maiores de 18 anos/i)).toBeVisible()
})

test('02 gender tabs filter listings', async ({ page }) => {
  await page.getByRole('button', { name: 'Homens' }).click()
  await expect(page.locator('.profile-card')).toHaveCount(1)
  await page.getByRole('button', { name: 'Todos' }).click()
  await expect(page.locator('.profile-card')).toHaveCount(9)
})

test('03 displays the nine demonstration profiles', async ({ page }) => {
  await expect(page.locator('.profile-card')).toHaveCount(9)
})

test('04 searches by profile name', async ({ page }) => {
  await page.getByLabel('Buscar por nome, bairro ou cidade').fill('Luna')
  await expect(page.locator('.profile-card')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Luna, 26' })).toBeVisible()
})

test('05 searches by neighborhood', async ({ page }) => {
  await page.getByLabel('Buscar por nome, bairro ou cidade').fill('Pinheiros')
  await expect(page.locator('.profile-card')).toHaveCount(1)
})

test('06 shows an empty state when there are no matches', async ({ page }) => {
  await page.getByLabel('Buscar por nome, bairro ou cidade').fill('sem resultado')
  await expect(page.locator('.empty-state')).toContainText('Tente outra busca')
})

test('07 filters by São Paulo', async ({ page }) => {
  await page.getByLabel('Selecionar cidade').selectOption('São Paulo')
  await expect(page.locator('.profile-card')).toHaveCount(2)
})

test('08 filters by Rio de Janeiro', async ({ page }) => {
  await page.getByLabel('Selecionar cidade').selectOption('Rio de Janeiro')
  await expect(page.locator('.profile-card')).toHaveCount(1)
})

test('09 advanced filters expose current search criteria', async ({ page }) => {
  await page.getByRole('button', { name: /Filtros avançados/i }).click()
  await expect(page.getByRole('region', { name: 'Filtros avançados de busca' })).toBeVisible()
  await expect(page.getByLabel('Idade mínima')).toBeVisible()
})

test('10 favorites toggle on and off', async ({ page }) => {
  const favorite = page.getByRole('button', { name: 'Adicionar aos favoritos' }).first()
  await favorite.click()
  await expect(page.getByRole('button', { name: 'Remover dos favoritos' }).first()).toContainText('♥')
  await page.getByRole('button', { name: 'Remover dos favoritos' }).first().click()
  await expect(page.getByRole('button', { name: 'Adicionar aos favoritos' }).first()).toContainText('♡')
})

test('11 a profile card opens its details', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir perfil de Luna' }).click()
  await expect(page.getByRole('dialog', { name: 'Perfil de Luna' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Perfil de Luna' }).getByRole('heading', { name: 'Luna, 26' })).toBeVisible()
})

test('12 profile details close with the close button', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir perfil de Luna' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('13 profile details close when clicking the backdrop', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir perfil de Luna' }).click()
  await page.locator('.profile-detail-backdrop').click({ position: { x: 5, y: 5 } })
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('14 profile details explain the platform does not mediate meetings', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir perfil de Luna' }).click()
  await expect(page.getByText(/não organiza nem intermedeia encontros/i)).toBeVisible()
})

test('15 the advertiser link opens the publication information', async ({ page }) => {
  await ensureNavigationOpen(page)
  await page.getByRole('link', { name: /Publicar anúncio/i }).click()
  await expect(page.locator('.announce-page')).toBeInViewport()
  await expect(page.locator('.announce-page').getByText(/tarifa fixa/i)).toBeVisible()
})

test('16 login opens the advertiser access screen', async ({ page }) => {
  await ensureNavigationOpen(page)
  await page.getByRole('link', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: /Acesse seu perfil/i })).toBeVisible()
})

test('16a a local offline account can be created and save a private draft', async ({ page }) => {
  await page.goto('/#entrar')
  await page.getByRole('button', { name: 'Criar conta local neste aparelho' }).click()
  await page.getByLabel('Seu nome').fill('Usuária Offline')
  await page.getByLabel('E-mail para identificar a conta local').fill('offline@example.com')
  await page.getByLabel('Senha local', { exact: true }).fill('SenhaOffline123')
  await page.getByLabel('Confirme a senha local', { exact: true }).fill('SenhaOffline123')
  await page.getByRole('button', { name: 'Criar conta neste aparelho' }).click()
  await expect(page.getByText(/Conta local temporária/)).toBeVisible()
  await page.getByLabel('Nome para exibição').fill('Rascunho local')
  await page.getByRole('button', { name: 'Salvar rascunho neste aparelho' }).click()
  await expect(page.locator('.profile-save-message')).toContainText(/Rascunho criptografado salvo neste aparelho/)
  await page.evaluate(() => { sessionStorage.removeItem('mock-advertiser-session'); localStorage.removeItem('offline-advertiser-session') })
  await page.goto('/#entrar')
  await page.getByLabel('E-mail de acesso').fill('offline@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('SenhaOffline123')
  await page.getByRole('button', { name: 'Entrar com conta local deste aparelho' }).click()
  await expect(page.getByLabel('Nome para exibição')).toHaveValue('Rascunho local')
})

test('17 city navigation opens the regional directory', async ({ page }) => {
  await ensureNavigationOpen(page)
  await page.locator('.nav a[href="#cidades"]').click()
  await expect(page.getByRole('heading', { name: /Encontre por cidade/i })).toBeVisible()
})

test('18 load more provides feedback', async ({ page }) => {
  await page.getByRole('button', { name: /Explorar mais perfis/i }).click()
  await expect(page.getByRole('status')).toContainText(/todos os perfis/i)
})

test('19 the city selector filters São Paulo', async ({ page }) => {
  await page.getByLabel('Selecionar cidade').selectOption('São Paulo')
  await expect(page.locator('.profile-card')).toHaveCount(2)
})

test('20 the city selector filters Salvador', async ({ page }) => {
  await page.getByLabel('Selecionar cidade').selectOption('Salvador')
  await expect(page.locator('.profile-card')).toHaveCount(1)
})

test('21 search scrolls to the directory', async ({ page }) => {
  await page.getByRole('button', { name: /Buscar/ }).click()
  await expect(page.locator('#perfis')).toBeInViewport()
})

test('22 primary navigation remains available on compact screens', async ({ page }) => {
  await ensureNavigationOpen(page)
  await expect(page.locator('.nav')).toBeVisible()
  await expect(page.locator('.nav a[href="#anunciar"]')).toBeVisible()
})

test('23 navigation reaches safety information', async ({ page }) => {
  await ensureNavigationOpen(page)
  await page.locator('.nav a[href="#seguranca"]').click()
  await expect(page.locator('#seguranca')).toBeInViewport()
})

test('24 profile pictures have alternative text', async ({ page }) => {
  await expect(page.locator('.profile-carousel-photo img[alt]')).toHaveCount(9)
})

test('25 page declares Brazilian Portuguese', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
})
