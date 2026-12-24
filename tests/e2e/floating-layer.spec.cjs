// The floating layer, the charts and the small gaps of the restyle, on the real built app. factory-e2e builds and serves it;
// QA_BASE_URL uses an app already served.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const { spawn, execFileSync } = require('node:child_process')
const fs = require('node:fs')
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

const NAMES = { latte: 'Honey latte', cherry: 'Coffee cherry', green: 'Kaffe green' }
const BEAN = { latte: '#5e2a08', cherry: '#7d1034', green: '#137a58' }

async function start(page, mode) {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript((mode) => {
    localStorage.setItem('kaffe.mode', mode)
    localStorage.setItem('kaffe.locale', 'en')
    localStorage.setItem('kaffe.welcomed', '1')
  }, mode)
  await page.goto(`${base}/`)
}
const openMenu = (page) => page.getByRole('button', { name: 'Menu', exact: true }).filter({ visible: true }).click()
const style = (el) =>
  el.evaluate((n) => {
    const s = getComputedStyle(n)
    return { blur: s.backdropFilter, radius: s.borderTopLeftRadius }
  })

test('menus and sheets are glass in every style', async ({ page }) => {
  await start(page, 'brew')
  await openMenu(page)
  for (const id of ['cherry', 'green', 'latte']) {
    await page.getByRole('button', { name: NAMES[id] }).click()
    const menu = await style(page.getByRole('menu'))
    expect(menu.blur).toContain('blur(')
    expect(menu.radius).toBe('16px')
  }
  await page.getByRole('menuitem', { name: /Kitchen setup/ }).click()
  expect((await style(page.getByRole('dialog', { name: 'Kitchen setup' }))).blur).toContain('blur(')
})

test('an open chart changes colour with the style', async ({ page }) => {
  await start(page, 'roast')
  const drawn = (hex) => page.locator(`svg [stroke="${hex}"]`).first()
  await expect(drawn(BEAN.latte)).toBeAttached()
  await openMenu(page)
  for (const id of ['cherry', 'green', 'latte']) {
    await page.getByRole('button', { name: NAMES[id] }).click()
    await expect(drawn(BEAN[id])).toBeAttached()
    for (const other of Object.keys(BEAN).filter((o) => o !== id)) await expect(drawn(BEAN[other])).toHaveCount(0)
  }
})

test('keyboard focus has the ring of the style', async ({ page }) => {
  await start(page, 'brew')
  await page.keyboard.press('Tab')
  const ring = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement)
    return { width: s.outlineWidth, kind: s.outlineStyle }
  })
  expect(ring).toEqual({ width: '2px', kind: 'solid' })
})

test('share pages are Honey latte', async () => {
  test.skip(!!process.env.QA_BASE_URL, 'reads the build in dist/')
  const dir = path.join(ROOT, 'dist/recipes')
  const file = fs.readdirSync(dir, { recursive: true }).find((f) => String(f).endsWith('index.html'))
  const html = fs.readFileSync(path.join(dir, String(file)), 'utf8')
  expect(html).toContain('background:#080402')
  expect(html).not.toMatch(/#060a09|#6fe0b8/)
})
