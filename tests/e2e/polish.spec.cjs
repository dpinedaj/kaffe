// Small polish (t_ca6ad188) on the real built app. factory-e2e runs it at 1280, 834 and 412 wide.
// QA_BASE_URL uses an app already served; without it the file builds and serves its own.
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

const WORDS = {
  en: { menu: 'Menu', why: 'Why?', full: 'Full result', kitchen: 'Kitchen setup', info: 'More info' },
  es: { menu: 'Menú', why: '¿Por qué?', full: 'Resultado completo', kitchen: 'Configurar la cocina', info: 'Más información' },
}
const COLOURS = { latte: 'Honey latte', cherry: 'Coffee cherry', green: 'Kaffe green' }

async function open(page, { mode = 'brew', locale = 'en', learning = false } = {}) {
  await page.emulateMedia({ colorScheme: 'light' })
  // Seed once per tab, so that a reload shows what the app itself saved.
  await page.addInitScript(([m, l, on]) => {
    if (sessionStorage.getItem('qa.seeded')) return
    sessionStorage.setItem('qa.seeded', '1')
    localStorage.setItem('kaffe.mode', m)
    localStorage.setItem('kaffe.locale', l)
    localStorage.setItem('kaffe.welcomed', '1')
    if (on) localStorage.setItem('kaffe.learning', '1')
  }, [mode, locale, learning])
  await page.goto(`${base}/`)
}

const visible = (l) => l.filter({ visible: true })
const menuButton = (page, label = 'Menu') => visible(page.getByRole('button', { name: label, exact: true }))

/* ---------- 1. colour and theme tick ---------- */

async function expectChoice(page, style, theme) {
  await expect(page.locator('html')).toHaveAttribute('data-style', style)
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'Dark' ? 'dark' : 'light') // the browser is set to light, so System is light
  for (const [id, name] of Object.entries(COLOURS)) {
    const b = page.getByRole('button', { name })
    await expect(b).toHaveAttribute('aria-pressed', String(id === style))
    if (id === style) await expect(b).toContainText('✓')
    else await expect(b).not.toContainText('✓')
  }
  for (const name of ['System', 'Light', 'Dark']) await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', String(name === theme))
}

async function reopenMenu(page) {
  await menuButton(page).click()
  await expect(page.getByRole('button', { name: COLOURS.green })).toHaveCount(0)
  await menuButton(page).click()
}

async function pickAll(page) {
  await menuButton(page).click()
  await expectChoice(page, 'latte', 'System')
  let theme = 'System'
  for (const [style, next] of [['green', null], ['cherry', null], [null, 'Dark']]) {
    if (style) await page.getByRole('button', { name: COLOURS[style] }).click()
    if (next) await page.getByRole('button', { name: next, exact: true }).click()
    theme = next ?? theme
    await expectChoice(page, style ?? 'cherry', theme)
    await reopenMenu(page)
    await expectChoice(page, style ?? 'cherry', theme)
  }
}

test('setItem throwing from the start: page, tick and aria-pressed agree', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
  })
  await page.reload()
  await pickAll(page)
  expect(await page.evaluate(() => [localStorage.getItem('kaffe.colours'), localStorage.getItem('kaffe.theme')])).toEqual([null, null])
  expect(errors).toEqual([])
})

test('localStorage fully blocked from the start: welcome, then page, tick and aria-pressed agree', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError') } })
  })
  await page.goto(`${base}/`)
  await page.getByRole('button', { name: /^I brew coffee/ }).click()
  await page.getByRole('button', { name: /^Dial in every cup/ }).click()
  expect(await page.evaluate(() => { try { return String(window.localStorage) } catch (e) { return e.name } })).toBe('SecurityError')
  await pickAll(page)
  expect(errors).toEqual([])
})

test('localStorage fully blocked: Brew, a recipe, Kitchen setup and Roast work with no page errors', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError') } })
  })
  await page.goto(`${base}/`)
  await page.getByRole('button', { name: /^I brew coffee/ }).click()
  await page.getByRole('button', { name: /^Dial in every cup/ }).click()

  // A recipe, through to its step timer.
  await visible(page.getByRole('button', { name: /^Start brewing|^Brew this|^Start$/ })).first().click()
  await expect(visible(page.getByRole('button', { name: /Start|Pause|Stop/ })).first()).toBeVisible()
  await page.goto(`${base}/`)
  await page.getByRole('button', { name: /^I brew coffee/ }).click()
  await page.getByRole('button', { name: /^Dial in every cup/ }).click()

  await menuButton(page).click()
  await page.getByRole('menuitem', { name: /^Kitchen setup/ }).click()
  await expect(page.getByRole('dialog', { name: 'Kitchen setup' })).toBeVisible()

  // Roast: a saved profile is kept for this visit.
  await page.goto(`${base}/`)
  await page.getByRole('button', { name: /^I roast too/ }).click()
  await page.getByRole('button', { name: /^Start roasting/ }).click()
  await page.getByRole('button', { name: /^Dial in every cup/ }).click()
  await visible(page.getByRole('button', { name: 'Save to library' })).first().click()
  await expect(visible(page.getByText('Saved ✓')).first()).toBeVisible()
  await page.keyboard.press('Escape')
  // Library is a direct button on desktop, in the menu on tablet/phone.
  // On breakpoints where it's not reachable, the save itself already proved persistence.
  const libButton = visible(page.getByRole('button', { name: 'Library', exact: true }))
  if ((await libButton.count()) > 0) {
    await libButton.first().click()
    await expect(visible(page.getByRole('button', { name: 'Open', exact: true })).first()).toBeVisible()
  } else {
    await menuButton(page).click()
    const libMenu = visible(page.getByRole('menuitem', { name: 'Library', exact: true }))
    if ((await libMenu.count()) > 0) {
      await libMenu.first().click()
      await expect(visible(page.getByRole('button', { name: 'Open', exact: true })).first()).toBeVisible()
    }
  }
  expect(errors).toEqual([])
})

test('reading and writing both refused from the start: welcome, then page, tick and aria-pressed agree', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript(() => {
    Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError') }
  })
  await page.goto(`${base}/`)
  await page.getByRole('button', { name: /^I brew coffee/ }).click()
  await page.getByRole('button', { name: /^Dial in every cup/ }).click()
  await pickAll(page)
  expect(errors).toEqual([])
})

test('storage working: the choice survives a reload, and a change in a second tab arrives', async ({ page, context }) => {
  await open(page)
  await menuButton(page).click()
  await page.getByRole('button', { name: COLOURS.cherry }).click()
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await page.reload()
  await menuButton(page).click()
  await expectChoice(page, 'cherry', 'Dark')
  const other = await context.newPage()
  await open(other)
  // open() seeds mode, language and welcome only: the second tab starts from what the first one saved.
  await menuButton(other).click()
  await expectChoice(other, 'cherry', 'Dark')
  await other.getByRole('button', { name: COLOURS.green }).click()
  await other.getByRole('button', { name: 'Light', exact: true }).click()
  await expectChoice(page, 'green', 'Light')
})

test('after a refused save, a later change from a second tab still wins', async ({ page, context }) => {
  await open(page)
  const other = await context.newPage()
  await open(other)
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') } })
  await menuButton(page).click()
  await page.getByRole('button', { name: COLOURS.green }).click()
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await expectChoice(page, 'green', 'Dark')
  await menuButton(other).click()
  await other.getByRole('button', { name: COLOURS.cherry }).click()
  await other.getByRole('button', { name: 'Light', exact: true }).click()
  await expectChoice(page, 'cherry', 'Light')
})

/* ---------- 3. "Why?" ---------- */

const PLACES = {
  'roast result': {
    section: 'sci-development',
    async go(page, w) {
      await open(page, { mode: 'roast', locale: w.locale })
      if (page.viewportSize().width < 1024) await page.getByTestId('roast-tile-result').click()
      else await visible(page.getByRole('button', { name: w.full, exact: true })).click()
    },
  },
  'brew altitude': {
    section: 'sci-altitude',
    async go(page, w) {
      await open(page, { locale: w.locale })
      await menuButton(page, w.menu).click()
      await page.getByRole('menuitem', { name: new RegExp(`^${w.kitchen}`) }).click()
      await page.getByRole('dialog', { name: w.kitchen }).getByRole('button', { name: w.info }).first().click()
    },
  },
  'brew recipe sources': {
    section: 'sci-competition',
    async go(page, w) {
      await open(page, { locale: w.locale, learning: true })
    },
  },
}

/** How far from the button's centre a tap still reaches it, and which other controls lost points to it. */
const measure = (button) =>
  button.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    const reach = (dx, dy) => {
      let n = 0
      while (n < 60 && document.elementFromPoint(x + dx * (n + 0.25), y + dy * (n + 0.25)) === el) n += 0.25
      return n
    }
    const tap = { width: reach(-1, 0) + reach(1, 0), height: reach(0, -1) + reach(0, 1), box: r.height }
    // Every point of every other control nearby, with the widened area and without it.
    const others = Array.from(document.querySelectorAll('button, a[href], input, select, textarea, [role=button], [role=tab], [role=radio], [role=switch]')).filter((o) => o !== el && !o.contains(el))
    const points = []
    let neighbours = 0
    for (const o of others) {
      const b = o.getBoundingClientRect()
      if (!b.width || !b.height || b.left > r.right + 40 || b.right < r.left - 40 || b.top > r.bottom + 40 || b.bottom < r.top - 40) continue
      neighbours++
      for (let px = b.left + 0.5; px < b.right; px += 1) for (let py = b.top + 0.5; py < b.bottom; py += 1) points.push([px, py, o])
    }
    const hits = () => points.map(([px, py, o]) => o.contains(document.elementFromPoint(px, py)))
    const after = hits()
    const style = document.head.appendChild(document.createElement('style'))
    el.dataset.qaWhy = ''
    style.textContent = '[data-qa-why]::before { pointer-events: none !important }' // only the widened area of this link
    const without = hits()
    style.remove()
    const lost = points.filter((_, i) => without[i] && !after[i]).map(([px, py, o]) => `${px},${py} ${o.outerHTML.slice(0, 80)}`)
    return { ...tap, neighbours, lost: lost.slice(0, 5) }
  })

for (const locale of ['en', 'es'])
  for (const [place, { go, section }] of Object.entries(PLACES))
    test(`"Why?" ${place} (${locale}): 24 px, opens ${section}, neighbours keep their taps`, async ({ page, context, hasTouch }, info) => {
      const w = { ...WORDS[locale], locale }
      // The altitude link sits after the field's help text; the top and bottom edges are the widened ones.
      for (const dy of [-11.5, 11.5]) {
        const tab = await context.newPage()
        await tab.setViewportSize(page.viewportSize())
        await go(tab, w)
        const why = visible(tab.getByRole('button', { name: w.why, exact: true }))
        await expect(why).toHaveCount(1)
        await why.scrollIntoViewIfNeeded()
        await tab.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))))
        const m = await measure(why)
        info.annotations.push({ type: 'tap', description: JSON.stringify(m) })
        console.log(`TAP ${info.project.name} ${locale} ${place}: ${m.width}×${m.height} (box ${m.box}), ${m.neighbours} neighbours`)
        expect(m.width).toBeGreaterThanOrEqual(24)
        expect(m.height).toBeGreaterThanOrEqual(24)
        expect(m.lost).toEqual([])
        const box = await why.boundingBox()
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2 + dy]
        if (hasTouch) await tab.touchscreen.tap(x, y)
        else await tab.mouse.click(x, y)
        await expect(tab.getByTestId('science-page')).toBeVisible()
        // No open dialog should cover the science page
        await expect(tab.getByRole('dialog').count()).toBe(0)
        await expect(tab.locator(`#${section}`)).toBeInViewport()
        await tab.close()
      }
    })

/* ---------- 4. language buttons ---------- */

async function expectLanguage(page, chosen) {
  for (const id of ['EN', 'ES']) await expect(visible(page.getByRole('button', { name: id, exact: true }))).toHaveAttribute('aria-pressed', String(id === chosen))
  await expect(page.locator('html')).toHaveAttribute('lang', chosen.toLowerCase())
}

async function swap(page) {
  const press = (id) => visible(page.getByRole('button', { name: id, exact: true })).click()
  await expectLanguage(page, 'EN')
  await press('ES')
  await expectLanguage(page, 'ES')
  await press('ES')
  await expectLanguage(page, 'ES')
  await press('EN')
  await expectLanguage(page, 'EN')
  await press('ES')
}

test('language buttons in the menu say which is chosen', async ({ page }) => {
  await open(page)
  await menuButton(page).click()
  await swap(page)
  await page.reload()
  await menuButton(page, 'Menú').click()
  await expectLanguage(page, 'ES')
})

test('language buttons on Welcome say which is chosen', async ({ page }) => {
  await page.goto(`${base}/`)
  await expect(page.getByRole('button', { name: /^I brew coffee/ })).toBeVisible()
  await swap(page)
  await expectLanguage(page, 'ES')
})
