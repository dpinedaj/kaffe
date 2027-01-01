// Real installs, one per colour style: what Chromium writes to disk, what the installed app presents, and what a
// browser tab knows afterwards. factory-e2e has nothing to serve here: pwa-host.cjs serves the run's build itself.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { ROOT, URL_, APP_ID, host, chromeManifest, pwa, pixels, difference, ready, menuButton, pick } = require('./pwa-host.cjs')
const { buildDir } = require('./run-build.cjs')

const STYLES = ['latte', 'cherry', 'green']
const SUFFIX = { latte: '', cherry: '-cherry', green: '-green' }
const manifestOf = (id) => `manifest${SUFFIX[id]}.webmanifest`
const FILES = {
  'Icons/192.png': (s) => [`icon${s}-192.png`, 192],
  'Icons/512.png': (s) => [`icon${s}-512.png`, 512],
  'Icons Maskable/512.png': (s) => [`maskable${s}-512.png`, 512],
}

test.beforeAll(async () => {
  test.setTimeout(180_000)
  await buildDir()
})

/** The icon files Chromium stored for the one installed app. */
function stored(profile) {
  const dir = path.join(profile, 'Default/Web Applications/Manifest Resources')
  const apps = fs.readdirSync(dir)
  expect(apps, 'one installed app, never a second one').toHaveLength(1)
  return Object.fromEntries(Object.keys(FILES).map((f) => [f, fs.readFileSync(path.join(dir, apps[0], f))]))
}

const installed = {}

for (const [n, id] of STYLES.entries()) {
  test(`A1 A2 A6: ${id}, chosen just before installing, is the icon Chromium installs`, async ({ viewport }, info) => {
    const h = await host({ viewport })
    try {
      const page = h.context.pages()[0]
      // Start on another style, so the choice is a change in this page with no reload.
      const before = STYLES[(n + 1) % 3]
      await page.addInitScript((s) => {
        if (!sessionStorage.getItem('seeded')) localStorage.setItem('kaffe.colours', s)
        sessionStorage.setItem('seeded', '1')
      }, before)
      await ready(page)
      await expect.poll(() => page.evaluate(() => window.__offers)).toEqual([`./${manifestOf(before)}`])
      await pick(page, id)
      // Chromium offers the install again, for the new manifest, and the menu shows its button.
      await expect.poll(() => page.evaluate(() => window.__offers.at(-1))).toBe(`./${manifestOf(id)}`)
      await expect(page.getByRole('menuitem', { name: 'Install Kaffe' })).toBeVisible()
      expect(await chromeManifest(page)).toMatchObject({ url: manifestOf(id), errors: [], appId: APP_ID, app: ['/kaffe/', './', './'] })
      await pwa(page, 'install', { manifestId: APP_ID })

      const files = stored(h.profile)
      for (const [name, source] of Object.entries(FILES)) {
        const [file, size] = source(SUFFIX[id])
        const [got, ...all] = await pixels(page, [files[name], ...STYLES.map((s) => fs.readFileSync(path.join(ROOT, 'public/icons', source(SUFFIX[s])[0])))], size)
        const diffs = all.map((a) => difference(got, a))
        info.annotations.push({ type: 'installed', description: `${id} ${name}: ${STYLES.map((s, i) => `${s} ${diffs[i].toFixed(2)}%`).join(', ')}` })
        expect(diffs[n], `installed ${name} is ${file}`).toBeLessThan(0.5)
        for (const [i, d] of diffs.entries()) if (i !== n) expect(d, `installed ${name} is not ${STYLES[i]}`).toBeGreaterThan(3)
      }
      installed[id] = files

      // The installed app's own window, in this style and then in each other one.
      // An install by DevTools starts as "open in a tab"; a person's install opens in its own window.
      await pwa(page, 'changeAppUserSettings', { manifestId: APP_ID, displayMode: 'standalone' })
      const opened = h.context.waitForEvent('page')
      await pwa(page, 'launch', { manifestId: APP_ID })
      const app = await opened
      await app.waitForLoadState()
      expect(await app.evaluate(() => matchMedia('(display-mode: standalone)').matches), 'a real app window').toBe(true)
      for (const other of STYLES) {
        await pick(app, other)
        await expect.poll(async () => (await chromeManifest(app)).url).toBe(manifestOf(other))
        await app.reload()
        const m = await chromeManifest(app)
        expect(m).toMatchObject({ url: manifestOf(other), errors: [], appId: APP_ID, app: ['/kaffe/', './', './'] })
        expect(m.icons[0]).toBe(`icons/icon${SUFFIX[other]}-192.png?v=3`)
        await menuButton(app).click()
        await expect(app.getByTestId('icon-note')).toBeVisible()
        await expect(app.getByRole('menuitem', { name: 'Install Kaffe' })).toHaveCount(0)
        await app.keyboard.press('Escape')

        // A browser tab in this style knows the app is there: no install offer. (The note in a tab has its own test below.)
        await page.reload()
        await expect.poll(() => page.evaluate(async () => (await navigator.getInstalledRelatedApps()).length)).toBeGreaterThan(0)
        await page.waitForTimeout(1500)
        expect(await page.evaluate(() => window.__offers), `installed as ${id}, tab in ${other}`).toEqual([])
        await menuButton(page).click()
        await expect(page.locator('[data-colour="green"]')).toBeVisible()
        await expect(page.getByRole('menuitem', { name: 'Install Kaffe' })).toHaveCount(0)
        await page.keyboard.press('Escape')
      }

      // Offline, after the service worker installed: the app window still opens and follows the style.
      await h.context.setOffline(true)
      h.server.closeAllConnections()
      h.server.close()
      for (const other of STYLES) {
        await pick(app, other)
        await app.reload()
        await expect(menuButton(app)).toBeVisible()
        expect((await chromeManifest(app)).url).toBe(manifestOf(other))
        expect(await app.evaluate(async () => (await fetch(document.querySelector('link[rel="apple-touch-icon"]').href)).ok)).toBe(true)
      }
    } finally {
      await h.close()
    }
  })
}

test('A3: every pair of styles stays within 9 %, on the files, the SVG and what Chromium installed', async ({}, info) => {
  // A loaded machine renders each icon set slower than the default limit; the comparisons are unchanged.
  test.setTimeout(120_000)
  const h = await host()
  try {
    const page = h.context.pages()[0]
    await page.goto(URL_)
    const sets = [
      ...Object.values(FILES).map((source) => [source('')[0], source('')[1], (s) => fs.readFileSync(path.join(ROOT, 'public/icons', source(SUFFIX[s])[0]))]),
      ...[192, 512].map((size) => [`icon.svg drawn at ${size}`, size, (s) => fs.readFileSync(path.join(ROOT, 'public/icons', `icon${SUFFIX[s]}.svg`))]),
      ...(Object.keys(installed).length === 3 ? Object.entries(FILES).map(([name, source]) => [`installed ${name}`, source('')[1], (s) => installed[s][name]]) : []),
    ]
    for (const [name, size, read] of sets) {
      const [latte, cherry, green] = await pixels(page, STYLES.map(read), size)
      const diffs = [difference(latte, cherry), difference(latte, green), difference(cherry, green)]
      info.annotations.push({ type: 'difference', description: `${name}: latte/cherry ${diffs[0].toFixed(2)}%, latte/green ${diffs[1].toFixed(2)}%, cherry/green ${diffs[2].toFixed(2)}%` })
      for (const d of diffs) {
        expect(d, name).toBeGreaterThan(0)
        expect(d, name).toBeLessThanOrEqual(9)
      }
    }
  } finally {
    await h.close()
  }
})

test('A1: with storage full, the chosen style still sets the icon for this visit', async ({ viewport }) => {
  const h = await host({ viewport })
  try {
    const page = h.context.pages()[0]
    await page.addInitScript(() => (Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }))
    await page.goto(URL_)
    await pick(page, 'green')
    await pick(page, 'cherry')
    await pick(page, 'cherry')
    await expect.poll(async () => (await chromeManifest(page)).url).toBe(manifestOf('cherry'))
  } finally {
    await h.close()
  }
})

test('A2: a style picked in one tab reaches the icon of another open tab', async ({ viewport }) => {
  const h = await host({ viewport })
  try {
    const first = h.context.pages()[0]
    await ready(first)
    const second = await h.context.newPage()
    await second.goto(URL_)
    await pick(first, 'green')
    await expect.poll(async () => (await chromeManifest(second)).url).toBe(manifestOf('green'))
  } finally {
    await h.close()
  }
})

test('A5: a browser tab of the installed app shows the note on every load', async ({ viewport }) => {
  test.setTimeout(150_000)
  const h = await host({ viewport })
  try {
    const page = h.context.pages()[0]
    await ready(page)
    await pwa(page, 'install', { manifestId: APP_ID })
    await pwa(page, 'changeAppUserSettings', { manifestId: APP_ID, displayMode: 'standalone' })
    let missing = 0
    // The browser's answer lands at a slightly different moment on every load: one load proves nothing.
    for (let n = 0; n < 40; n++) {
      await page.reload()
      await page.waitForTimeout(700)
      await menuButton(page).click()
      expect(await page.evaluate(async () => (await navigator.getInstalledRelatedApps()).length)).toBeGreaterThan(0)
      if (!(await page.getByTestId('icon-note').isVisible())) missing++
    }
    expect(missing, 'loads out of 40 with no note').toBe(0)
  } finally {
    await h.close()
  }
})
