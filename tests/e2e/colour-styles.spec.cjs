// The "Colours" setting on the real built app. factory-e2e builds and serves it; QA_BASE_URL uses an app already served.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const { spawn, execFileSync } = require('node:child_process')
const net = require('node:net')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
let server
let base = process.env.QA_BASE_URL

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })

test.beforeAll(async () => {
  if (base) return
  test.setTimeout(180_000)
  execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore' })
  const port = await freePort()
  server = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
  base = `http://127.0.0.1:${port}`
  await expect.poll(() => fetch(base).then((r) => r.ok, () => false), { timeout: 30_000 }).toBe(true)
})
test.afterAll(() => server?.kill())

const PAGE = { latte: { light: '#ebdfce', dark: '#080402' }, cherry: { light: '#ecd3da', dark: '#060207' }, green: { light: '#e4ebe1', dark: '#060a08' } }
const NAMES = { latte: 'Honey latte', cherry: 'Coffee cherry', green: 'Kaffe green' }

const look = (page) =>
  page.evaluate(() => ({
    style: document.documentElement.dataset.style,
    page: getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim(),
    bar: document.querySelector('meta[name="theme-color"]').getAttribute('content'),
    logo: getComputedStyle(document.querySelector('[data-testid="logo"] rect')).fill,
  }))

const openMenu = (page) => page.getByRole('button', { name: 'Menu', exact: true }).filter({ visible: true }).click()

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript(() => {
    localStorage.setItem('kaffe.mode', 'brew')
    localStorage.setItem('kaffe.locale', 'en')
    localStorage.setItem('kaffe.welcomed', '1')
  })
  await page.goto(`${base}/`)
})

test('everyone starts on Honey latte, and a picked style applies at once and survives a reload', async ({ page }) => {
  await expect.poll(async () => (await look(page)).style).toBe('latte')
  const logos = new Set()
  for (const id of ['cherry', 'green', 'latte']) {
    await openMenu(page)
    const option = page.getByRole('button', { name: NAMES[id] })
    await option.click()
    await expect(option).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await look(page)).bar).toBe(PAGE[id].light)
    await page.reload()
    const now = await look(page)
    expect(now).toMatchObject({ style: id, page: PAGE[id].light, bar: PAGE[id].light })
    logos.add(now.logo)
  }
  expect(logos.size).toBe(3)
})

test('each style follows Light, Dark and System', async ({ page }) => {
  for (const id of ['latte', 'cherry', 'green']) {
    await openMenu(page)
    await page.getByRole('button', { name: NAMES[id] }).click()
    for (const [choice, os, mode] of [['Dark', 'light', 'dark'], ['Light', 'dark', 'light'], ['System', 'dark', 'dark'], ['System', 'light', 'light']]) {
      await page.emulateMedia({ colorScheme: os })
      await page.getByRole('menu').getByRole('radio', { name: choice }).or(page.getByRole('menu').getByRole('button', { name: choice, exact: true })).click()
      await expect.poll(async () => (await look(page)).bar).toBe(PAGE[id][mode])
    }
    await page.keyboard.press('Escape')
  }
})
