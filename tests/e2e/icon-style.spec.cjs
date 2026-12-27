// The installed icon follows the colour style, on the real built app. factory-e2e builds and serves it; QA_BASE_URL uses an app already served.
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

const NAMES = { latte: 'Honey latte', cherry: 'Coffee cherry', green: 'Kaffe green' }
const SUFFIX = { latte: '', cherry: '-cherry', green: '-green' }
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  desktop: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
}

/** Opens the app; `device` fakes the user agent, `installed` the standalone window. */
async function open(page, { device, installed = false, locale = 'en', style } = {}) {
  await page.addInitScript(
    ({ ua, installed, locale, style }) => {
      localStorage.setItem('kaffe.mode', 'brew')
      localStorage.setItem('kaffe.locale', locale)
      localStorage.setItem('kaffe.welcomed', '1')
      if (style && !sessionStorage.getItem('seeded')) localStorage.setItem('kaffe.colours', style)
      sessionStorage.setItem('seeded', '1')
      if (ua) Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua })
      if (ua && /iPhone/.test(ua)) Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined })
      if (installed) {
        const real = window.matchMedia.bind(window)
        window.matchMedia = (q) => (q === '(display-mode: standalone)' ? { matches: true, addEventListener() {}, removeEventListener() {} } : real(q))
      }
    },
    { ua: device && UA[device], installed, locale, style },
  )
  await page.goto(`${base}/`)
}

const menuButton = (page) => page.getByRole('button', { name: /^Men[uú]$/ }).filter({ visible: true })
const pick = async (page, id) => {
  const option = page.locator(`[data-colour="${id}"]`)
  if (!(await option.isVisible())) await menuButton(page).click()
  await option.click()
}

/** What the browser would install from: the page's manifest and touch icon, fetched. */
const offered = (page) =>
  page.evaluate(async () => {
    const link = (rel) => document.querySelector(`link[rel="${rel}"]`)
    const manifest = await (await fetch(link('manifest').href)).json()
    const icons = [...manifest.icons.map((i) => new URL(i.src, link('manifest').href).href), link('apple-touch-icon').href]
    const ok = await Promise.all(icons.map((u) => fetch(u).then((r) => r.ok)))
    return {
      manifest: link('manifest').getAttribute('href'),
      touch: link('apple-touch-icon').getAttribute('href'),
      icon: manifest.icons[0].src,
      app: [manifest.id, manifest.start_url, manifest.scope],
      allIconsLoad: ok.every(Boolean),
    }
  })

const expected = (id) => ({
  manifest: `./manifest${SUFFIX[id]}.webmanifest`,
  touch: `./icons/apple-touch-icon${SUFFIX[id]}.png?v=3`,
  icon: `icons/icon${SUFFIX[id]}-192.png?v=3`,
  app: ['/kaffe/', './', './'],
  allIconsLoad: true,
})

test('A1: each style offers its own icon at once and after a reload', async ({ page }) => {
  await open(page)
  expect(await offered(page)).toEqual(expected('latte'))
  for (const id of ['cherry', 'green', 'latte']) {
    await pick(page, id)
    await expect.poll(() => offered(page)).toEqual(expected(id))
    await page.reload()
    expect(await offered(page)).toEqual(expected(id))
  }
})

test('A1: a change of colours drops the old install prompt and takes the new one', async ({ page }) => {
  await open(page)
  const install = page.getByRole('menuitem', { name: 'Install Kaffe' })
  const offer = (name) =>
    page.evaluate((name) => {
      const e = new Event('beforeinstallprompt', { cancelable: true })
      e.prompt = async () => void (window.__prompted = name)
      e.userChoice = Promise.resolve({ outcome: 'dismissed' })
      window.dispatchEvent(e)
    }, name)
  await menuButton(page).click()
  await offer('old')
  await expect(install).toBeVisible()
  await pick(page, 'cherry')
  await expect(install).toBeHidden()
  await offer('new')
  await install.click()
  expect(await page.evaluate(() => window.__prompted)).toBe('new')
})

test('A1: the iPhone install guide shows the chosen style’s icon', async ({ page }) => {
  await open(page, { device: 'ios', style: 'green' })
  await menuButton(page).click()
  await page.getByRole('menuitem', { name: 'Install Kaffe' }).click()
  const picture = page.getByRole('dialog').locator('img')
  await expect(picture).toHaveAttribute('src', './icons/icon-green-192.png?v=3')
  expect(await picture.evaluate((i) => i.decode().then(() => i.naturalWidth))).toBe(192)
})

test('A2: an installed app opened in another style presents that style, same app', async ({ page }) => {
  await open(page, { installed: true, style: 'cherry' })
  expect(await offered(page)).toEqual(expected('cherry'))
})

const NOTES = [
  ['android', 'en', /^The app icon can take a day or more to match/],
  ['ios', 'en', /^The Home Screen icon may stay as it was/],
  ['desktop', 'en', /^In Chrome, the app icon can take a day or more/],
  ['android', 'es', /^El ícono de la app puede tardar/],
  ['ios', 'es', /^El ícono en la pantalla de inicio/],
  ['desktop', 'es', /^En Chrome, el ícono de la app/],
]
for (const [device, locale, text] of NOTES) {
  test(`A5: installed on ${device} (${locale}), the menu says what to expect of the icon`, async ({ page }, info) => {
    await open(page, { device, locale, installed: true })
    await menuButton(page).click()
    const note = page.getByTestId('icon-note')
    await note.scrollIntoViewIfNeeded()
    await expect(note).toHaveText(text)
    const box = await note.boundingBox()
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width)
    await page.screenshot({ path: path.join(ROOT, 'qa-artifacts', `icon-note-${device}-${locale}-${info.project.name}.png`) })
  })
}

test('A5: in a browser tab there is no note', async ({ page }) => {
  await open(page)
  await menuButton(page).click()
  await expect(page.locator('[data-colour="cherry"]')).toBeVisible()
  await expect(page.getByTestId('icon-note')).toHaveCount(0)
})

test('A6: a tab that the browser reports as installed, in another style, offers no install', async ({ page }) => {
  await page.addInitScript(() => (navigator.getInstalledRelatedApps = async () => [{ platform: 'webapp' }]))
  await open(page, { style: 'green' })
  await menuButton(page).click()
  await expect(page.getByTestId('icon-note')).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Install Kaffe' })).toHaveCount(0)
})

test('A6: offline, every style still loads with its manifest and icons', async ({ page, context }) => {
  await open(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await context.setOffline(true)
  for (const id of ['cherry', 'green', 'latte']) {
    await pick(page, id)
    await page.reload()
    await expect(menuButton(page)).toBeVisible()
    expect(await offered(page), NAMES[id]).toEqual(expected(id))
  }
})
