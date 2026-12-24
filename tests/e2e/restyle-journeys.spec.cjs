/**
 * QA journeys for the restyle and the colour styles (builds t_5165d4e0, t_0f2ea70c), on computer, tablet and phone.
 * Real built app, no faked responses. factory-e2e builds and serves it; QA_BASE_URL uses an app already served.
 */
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

const STYLES = ['latte', 'cherry', 'green']
const INK = { latte: { light: '#ebdfce', dark: '#080402' }, cherry: { light: '#ecd3da', dark: '#060207' }, green: { light: '#e4ebe1', dark: '#060a08' } }
const note = (description) => test.info().annotations.push({ type: 'measured', description })
const wide = (page) => page.viewportSize().width >= 1024
const visible = (locator) => locator.filter({ visible: true }).first()
const menuButton = (page, name = 'Menu') => visible(page.getByRole('button', { name, exact: true }))
const ink = (page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim())
const stored = (page) => page.evaluate(() => ({ ...localStorage }))

function trackErrors(page) {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  return errors
}

/** Seeds only what is not there yet, so a choice made in the test survives a reload. */
async function start(page, { mode = 'brew', locale = 'en', extra = {}, scheme = 'light' } = {}) {
  await page.emulateMedia({ colorScheme: scheme })
  await page.addInitScript((data) => {
    for (const [k, v] of Object.entries(data)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v)
  }, { 'kaffe.mode': mode, 'kaffe.locale': locale, 'kaffe.welcomed': '1', ...extra })
  await page.goto(`${base}/`)
}

test('V2 brew: welcome screen to a running timer', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto(`${base}/`)
  await page.getByRole('button', { name: /I brew coffee/ }).click()
  await page.getByRole('button', { name: /Dial in every cup/ }).click()
  await visible(page.getByRole('button', { name: /Start/ })).click()
  const timer = page.getByRole('dialog').getByRole('timer')
  await expect(timer).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click()
  await expect(timer).toHaveText(/^0:0[2-9]/, { timeout: 10_000 })
  note(`timer at ${(await timer.innerText()).split('\n')[0]}`)
  expect(errors).toEqual([])
})

test('V3 plan a roast, change the curve, save it to the library, find it after a reload', async ({ page }) => {
  const errors = trackErrors(page)
  await start(page, { mode: 'roast' })
  const save = () => visible(page.getByRole('button', { name: 'Save to library' })).click()
  const library = async () => JSON.parse((await stored(page))['kaffe.library.v1'] ?? '[]')
  const closeLibrary = async () => {
    if (!wide(page)) await page.getByTestId('library-sheet').getByRole('button', { name: 'Close' }).click()
    else await visible(page.getByTestId('mode-bar').getByRole('tab', { name: /Plan/ })).click()
  }
  await save()
  const [original] = await library()
  await closeLibrary()

  await visible(page.getByRole('button', { name: 'Smooth curve' })).click()
  const handles = page.getByTestId('curve-handle')
  await expect(handles.first()).toBeAttached()
  const handle = handles.nth(Math.floor((await handles.count()) / 2))
  await handle.scrollIntoViewIfNeeded()
  const box = await handle.boundingBox()
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y - 30, { steps: 8 })
  await page.mouse.up()
  const moved = await handle.boundingBox()
  expect(moved.y).toBeLessThan(box.y - 10)
  await save()
  await expect.poll(async () => JSON.stringify(await library()).length).toBeGreaterThan(2)
  const saved = await library()
  const changed = saved.find((r) => r.id !== original.id) ?? saved[0]
  const curve = (r) => JSON.stringify({ ...r, id: 0, name: 0, createdAt: 0, updatedAt: 0, savedAt: 0 })
  expect(curve(changed)).not.toBe(curve(original))
  await page.reload()
  expect(await library()).toEqual(saved)
  await visible(page.getByTestId('mode-bar').getByRole('tab', { name: /Library/ })).click()
  await expect(visible(page.getByTestId('library-row'))).toBeVisible()
  note(`${saved.length} saved, handle moved ${Math.round(box.y - moved.y)} px`)
  expect(errors).toEqual([])
})

test('V4 the example files open in Review', async ({ page }) => {
  const errors = trackErrors(page)
  await start(page, { mode: 'roast' })
  await visible(page.getByTestId('mode-bar').getByRole('tab', { name: /Review/ })).click()
  // Each file that opens joins the board under the profile name written inside it.
  const chart = () => visible(page.locator('svg[role=img]')).innerHTML()
  const onBoard = (name) => page.locator('main').getByText(name, { exact: true })
  await expect(onBoard('Rwanda_Nordic2')).toHaveCount(0)
  await visible(page.getByRole('button', { name: 'Example profiles' })).click()
  await expect(onBoard('Rwanda_Nordic2').first()).toBeAttached()
  await expect(onBoard('Rwanda_Nordic3').first()).toBeAttached()
  const two = await chart()
  await visible(page.getByRole('button', { name: 'Example log' })).click()
  await expect.poll(async () => (await chart()) !== two).toBe(true)
  note('both example profiles listed; the example log redraws the chart')
  expect(errors).toEqual([])
})

test('V5 day and night: the choice is kept after a reload, against the system setting', async ({ page }) => {
  await start(page)
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  for (const [choice, scheme, mode] of [['Dark', 'light', 'dark'], ['Light', 'dark', 'light']]) {
    await page.emulateMedia({ colorScheme: scheme })
    await menuButton(page).click()
    await page.getByRole('menu').getByRole('radio', { name: choice }).or(page.getByRole('menu').getByRole('button', { name: choice, exact: true })).click()
    await expect.poll(theme).toBe(mode)
    await page.reload()
    expect(await theme()).toBe(mode)
    expect(await ink(page)).toBe(INK.latte[mode])
  }
})

/** Open, see it, close it, see it gone. */
async function openClose(page, opener, layer, how = 'Escape') {
  await opener.click()
  await expect(layer()).toBeVisible()
  if (how === 'Escape') await page.keyboard.press('Escape')
  else await how.click()
  await expect(layer()).toBeHidden()
}

for (const mode of ['brew', 'roast'])
  test(`V6 ${mode}: every menu and sheet opens and closes`, async ({ page }) => {
    test.setTimeout(150_000)
    const errors = trackErrors(page)
    await start(page, { mode })
    const dialog = () => page.getByRole('dialog').filter({ visible: true }).last()
    const menu = () => page.getByRole('menu')
    const done = []
    const run = async (name, opener, layer = dialog) => {
      await test.step(name, () => openClose(page, opener, layer))
      done.push(name)
    }
    await run('app menu', menuButton(page), menu)
    for (const item of ['Back up or restore', ...(mode === 'brew' ? ['Kitchen setup'] : [])]) {
      await menuButton(page).click()
      await run(item, page.getByRole('menuitem', { name: new RegExp(item) }))
    }
    if (!wide(page)) await run('section menu', page.getByRole('button', { name: 'Switch section' }), menu)
    await run('coach', visible(page.getByRole('button', { name: /^Ask Luci$/ })))
    if (wide(page)) {
      const links = mode === 'brew' ? [/^All details/, /^\d+ recipes/] : [/^All details/, /^Green lots/, /^Weights and strategy/, /^Edit zones/, /^All roasts/, /^Full result/]
      for (const name of links)
        await run(String(name), visible(page.getByRole('button', { name })), String(name).includes('Green lots') ? () => page.getByTestId('library-layer').locator('> div:not([inert])').first() : dialog)
    } else {
      const prefix = mode === 'brew' ? 'tile-' : 'roast-tile-'
      const ids = await page.locator(`[data-testid^="${prefix}"]`).filter({ visible: true }).evaluateAll((els) => els.map((e) => e.dataset.testid))
      expect(ids.length).toBeGreaterThanOrEqual(mode === 'brew' ? 4 : 6)
      for (const id of ids) await run(id, page.getByTestId(id))
      if (mode === 'roast') {
        await visible(page.getByTestId('mode-bar').getByRole('tab', { name: /Library/ })).click()
        const sheet = page.getByTestId('library-sheet')
        await expect(sheet).toBeVisible()
        await sheet.getByRole('button', { name: 'Close' }).click()
        await expect(sheet).toHaveAttribute('inert', '') // it stays in the page, out of reach
        done.push('library')
      }
    }
    note(`${done.length} opened and closed: ${done.join(', ')}`)
    expect(errors).toEqual([])
  })

/**
 * Tab through the screen. At every stop the control is photographed focused and again blurred: the two pictures
 * must differ, or a keyboard user cannot see where they are.
 */
async function focusStops(page, max) {
  const missing = []
  let stops = 0
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const info = await page.evaluate(async () => {
      const el = document.activeElement
      if (!el || el === document.body) return null
      await new Promise((r) => setTimeout(r, 250)) // let transitions and scrolling finish
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height, name: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40) }
    })
    if (!info) continue
    const v = page.viewportSize()
    const x = Math.max(0, info.x - 6)
    const y = Math.max(0, info.y - 6)
    const clip = { x, y, width: Math.min(v.width, info.x + info.width + 6) - x, height: Math.min(v.height, info.y + info.height + 6) - y }
    if (clip.width <= 0 || clip.height <= 0) {
      missing.push(`${info.name}: off screen`)
      continue
    }
    stops++
    const shot = () => page.screenshot({ clip, animations: 'disabled', caret: 'hide' })
    const focused = await shot()
    await page.evaluate(() => {
      window.__f = document.activeElement
      window.__f.blur()
    })
    await page.waitForTimeout(200)
    if (focused.equals(await shot())) missing.push(info.name)
    await page.evaluate(() => window.__f.focus({ preventScroll: true, focusVisible: true }))
  }
  return { stops, missing }
}

for (const style of STYLES)
  for (const scheme of ['light', 'dark'])
    test(`V9 keyboard focus is visible: ${style} ${scheme}`, async ({ page }) => {
      test.setTimeout(120_000)
      const found = []
      for (const mode of ['brew', 'roast']) {
        await start(page, { mode, scheme, extra: { 'kaffe.colours': style } })
        await page.evaluate((m) => localStorage.setItem('kaffe.mode', m), mode)
        await page.reload()
        await page.waitForLoadState('networkidle')
        const r = await focusStops(page, 25)
        expect(r.stops).toBeGreaterThan(8)
        found.push({ mode, ...r })
      }
      await menuButton(page).focus()
      await page.keyboard.press('Enter')
      found.push({ mode: 'menu', ...(await focusStops(page, 14)) })
      note(found.map((f) => `${f.mode}: ${f.stops} stops`).join(', '))
      expect(found.flatMap((f) => f.missing.map((m) => `${f.mode}: ${m}`))).toEqual([])
    })

/** Backdrop blur and background alpha of an element. */
const surface = (locator, pseudo) =>
  locator.evaluate((n, pseudo) => {
    const s = getComputedStyle(n, pseudo)
    const c = document.createElement('canvas').getContext('2d')
    c.fillStyle = s.backgroundColor
    c.fillRect(0, 0, 1, 1)
    let alpha = c.getImageData(0, 0, 1, 1).data[3]
    // Sheets paint with a gradient over a clear background colour: then every stop has to be opaque.
    if (alpha < 255 && s.backgroundImage.startsWith('linear-gradient')) {
      const stops = s.backgroundImage.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/gi) ?? []
      alpha = Math.min(
        ...stops.map((stop) => {
          c.clearRect(0, 0, 1, 1)
          c.fillStyle = stop
          c.fillRect(0, 0, 1, 1)
          return c.getImageData(0, 0, 1, 1).data[3]
        }),
      )
    }
    return { blur: s.backdropFilter, alpha }
  }, pseudo)

for (const feature of ['prefers-reduced-transparency:reduce', 'prefers-contrast:more'])
  test(`V10 menus, sheets and header are solid with ${feature}`, async ({ page, context }) => {
    test.setTimeout(150_000)
    const [name, value] = feature.split(':')
    const seen = []
    for (const style of STYLES)
      for (const scheme of ['light', 'dark']) {
        await start(page, { scheme })
        await page.evaluate((s) => localStorage.setItem('kaffe.colours', s), style)
        const cdp = await context.newCDPSession(page)
        await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name, value }] })
        await page.reload()
        expect(await page.evaluate((q) => matchMedia(q).matches, `(${name}: ${value})`)).toBe(true)
        const check = async (label, locator, pseudo) => {
          const s = await surface(locator, pseudo)
          seen.push(label)
          expect.soft(s.blur, `${style} ${scheme} ${label} blur`).toBe('none')
          expect.soft(s.alpha, `${style} ${scheme} ${label} background alpha`).toBe(255)
        }
        if (!wide(page)) await check('header', page.getByTestId('phone-header'), '::before') // the header paints behind its content
        await menuButton(page).click()
        await check('menu', page.getByRole('menu'))
        await page.getByRole('menuitem', { name: /Kitchen setup/ }).click()
        await check('sheet', page.getByRole('dialog', { name: 'Kitchen setup' }))
        await page.keyboard.press('Escape')
        await cdp.detach()
      }
    note(`${seen.length} surfaces solid`)
  })

test('V12 each style with Light, Dark and System, kept after a reload', async ({ page }) => {
  test.setTimeout(150_000)
  await start(page)
  expect(await page.evaluate(() => document.documentElement.dataset.style)).toBe('latte')
  const pick = async (name) => {
    await menuButton(page).click()
    await page.getByRole('menu').getByRole('radio', { name }).or(page.getByRole('menu').getByRole('button', { name, exact: true })).click()
    await page.keyboard.press('Escape')
  }
  let combos = 0
  for (const [id, label] of [['cherry', 'Coffee cherry'], ['green', 'Kaffe green'], ['latte', 'Honey latte']]) {
    await pick(label)
    for (const [theme, os, mode] of [['Light', 'dark', 'light'], ['Dark', 'light', 'dark'], ['System', 'light', 'light'], ['System', 'dark', 'dark']]) {
      await page.emulateMedia({ colorScheme: os })
      await pick(theme)
      await expect.poll(() => ink(page)).toBe(INK[id][mode])
      await page.reload()
      expect(await ink(page), `${id} ${theme} on a ${os} system`).toBe(INK[id][mode])
      expect((await stored(page))['kaffe.colours']).toBe(id)
      combos++
    }
  }
  note(`${combos} combinations kept after reload`)
})

for (const style of STYLES)
  for (const scheme of ['light', 'dark'])
    test(`V13 no flash of another style on load: ${style} ${scheme}`, async ({ page }) => {
      // Every animation frame from the first one: the page colour and the browser bar colour that are in force.
      await page.addInitScript(() => {
        window.__seen = []
        const look = () => {
          const root = document.documentElement
          if (root) {
            const c = getComputedStyle(root).getPropertyValue('--color-ink').trim()
            const bar = document.querySelector('meta[name="theme-color"]')?.getAttribute('content')
            const app = !!document.getElementById('root')?.firstChild
            window.__seen.push({ c, bar, app })
          }
          if (window.__seen.length < 120) requestAnimationFrame(look)
        }
        requestAnimationFrame(look)
        new MutationObserver((_, o) => {
          const root = document.getElementById('root')
          if (!root) return
          // The first moment the body exists, before the app has run.
          window.__early = {
            style: document.documentElement.dataset.style,
            theme: document.documentElement.dataset.theme,
            bar: document.querySelector('meta[name="theme-color"]').getAttribute('content'),
            app: !!root.firstChild,
          }
          o.disconnect()
        }).observe(document, { childList: true, subtree: true })
      })
      await start(page, { scheme, extra: { 'kaffe.colours': style } })
      for (let i = 0; i < 3; i++) {
        await page.reload()
        await page.waitForTimeout(700)
        const { early, seen } = await page.evaluate(() => ({ early: window.__early, seen: window.__seen }))
        expect(early).toEqual({ style, theme: scheme, bar: INK[style][scheme], app: false })
        const colours = [...new Set(seen.map((s) => s.c).filter(Boolean))]
        const bars = [...new Set(seen.map((s) => s.bar).filter(Boolean))]
        expect(colours).toEqual([INK[style][scheme]])
        expect(bars).toEqual([INK[style][scheme]])
      }
    })

test('V14 an open Review chart changes with the style and with day and night', async ({ page }) => {
  await start(page, { mode: 'roast' })
  await visible(page.getByTestId('mode-bar').getByRole('tab', { name: /Review/ })).click()
  await visible(page.getByRole('button', { name: 'Example profiles' })).click()
  await expect(visible(page.locator('svg[role=img] path'))).toBeAttached()
  const paint = () =>
    page.evaluate(() => {
      const out = new Set()
      for (const svg of document.querySelectorAll('svg[role=img]'))
        if (svg.checkVisibility())
          for (const n of svg.querySelectorAll('*')) {
            const s = getComputedStyle(n)
            out.add(`${s.fill} ${s.stroke} ${s.stopColor}`)
          }
      return [...out].sort().join('|')
    })
  const looks = new Map()
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme })
    for (const label of ['Coffee cherry', 'Kaffe green', 'Honey latte']) {
      await menuButton(page).click()
      await page.getByRole('button', { name: label }).click()
      await page.keyboard.press('Escape')
      await page.waitForTimeout(300)
      looks.set(`${label} ${scheme}`, await paint())
    }
  }
  expect(new Set(looks.values()).size).toBe(6)
})

for (const [locale, t] of [
  ['en', { menu: 'Menu', group: 'Colours', names: ['Honey latte', 'Coffee cherry', 'Kaffe green'] }],
  ['es', { menu: 'Menú', group: 'Colores', names: ['Latte con miel', 'Cereza de café', 'Verde Kaffe'] }],
])
  test(`V15 "${t.group}" by keyboard, with names a screen reader can say (${locale})`, async ({ page }) => {
    await start(page, { locale })
    await menuButton(page, t.menu).focus()
    await page.keyboard.press('Enter')
    const group = page.getByRole('group', { name: t.group })
    await expect(group).toBeVisible()
    await expect(group).toMatchAriaSnapshot(`
      - group "${t.group}":
        - button "${t.names[0]}" [pressed]
        - button "${t.names[1]}"
        - button "${t.names[2]}"
    `)
    const focusedName = () => page.evaluate(() => document.activeElement.textContent.replace('✓', '').trim())
    for (let i = 0; i < 25 && (await focusedName()) !== t.names[0]; i++) await page.keyboard.press('Tab')
    expect(await focusedName()).toBe(t.names[0])
    for (const [i, key, id] of [[1, 'Space', 'cherry'], [2, 'Enter', 'green']]) {
      await page.keyboard.press('Tab')
      expect(await focusedName()).toBe(t.names[i])
      await page.keyboard.press(key)
      await expect(group.getByRole('button', { name: t.names[i] })).toHaveAttribute('aria-pressed', 'true')
      await expect(group.locator('[aria-pressed="true"]')).toHaveCount(1)
      await expect.poll(() => ink(page)).toBe(INK[id].light)
    }
    // The setting sits directly under Theme, and each name fits in its button.
    const layout = await page.evaluate(() => {
      const g = document.querySelector('[aria-labelledby="colours-label"]')
      const before = g.parentElement.previousElementSibling.textContent
      // The tick badge overhangs the corner on purpose, so measure the name itself.
      const clipped = [...g.querySelectorAll('button')].filter((b) => {
        const name = [...b.querySelectorAll('span')].find((n) => n.textContent.trim().length > 1)
        const [n, r] = [name.getBoundingClientRect(), b.getBoundingClientRect()]
        return n.left < r.left || n.right > r.right || n.bottom > r.bottom || name.scrollWidth > name.clientWidth + 1
      }).length
      const sizes = [...g.querySelectorAll('button')].map((b) => [b.offsetWidth, b.offsetHeight])
      return { before, clipped, sizes }
    })
    expect(layout.before).toMatch(locale === 'en' ? /^Theme/ : /^Tema/)
    expect(layout.clipped).toBe(0)
    for (const [w, h] of layout.sizes) expect(Math.min(w, h)).toBeGreaterThanOrEqual(44)
    note(`option sizes ${JSON.stringify(layout.sizes)}`)
  })

test('V16 saved coffees and no saved style: Honey latte, every entry kept', async ({ page }) => {
  const errors = trackErrors(page)
  await start(page)
  // The bag sheet: the Coffee card on wide screens, the Coffee tile on phones and tablets.
  const bagSheet = async () => {
    if (wide(page)) await visible(page.getByRole('button', { name: /^All details/ })).click()
    else await page.getByTestId('tile-coffee').click()
    return page.getByRole('dialog').first()
  }
  const sheet = await bagSheet()
  // Saving is offered once the bag says something about the coffee.
  await sheet.getByRole('combobox', { name: 'Origin' }).selectOption({ label: 'Colombia — Huila' })
  await sheet.getByRole('textbox', { name: 'Name' }).fill('QA Huila')
  await sheet.getByRole('button', { name: 'Save to My coffees' }).click()
  await expect(sheet.getByTestId('save-coffee')).toContainText(/QA Huila|Saved/)
  // As a user of the previous version has it: their data, and no colour style.
  await page.evaluate(() => localStorage.removeItem('kaffe.colours'))
  const before = await stored(page)
  expect(JSON.parse(before['kaffe.coffees.v1'])).toHaveLength(1)
  await page.reload()
  await page.waitForLoadState('networkidle')
  expect(await page.evaluate(() => document.documentElement.dataset.style)).toBe('latte')
  const after = await stored(page)
  for (const [k, v] of Object.entries(before)) expect(after[k], k).toBe(v)
  await (await bagSheet()).getByRole('button', { name: /^My coffees/ }).click()
  await expect(page.getByRole('dialog').last().getByText('QA Huila').first()).toBeVisible()
  expect(errors).toEqual([])
})

test('V17 the logo follows style and day/night; installed, tab and share icons stay one', async ({ page }) => {
  await start(page)
  const look = () =>
    page.evaluate(() => {
      const logo = [...document.querySelectorAll('[data-testid="logo"]')].find((l) => l.checkVisibility())
      const r = logo.getBoundingClientRect()
      return {
        fills: [...logo.querySelectorAll('rect, path, ellipse, circle')].map((n) => getComputedStyle(n).fill).join(' '),
        size: `${Math.round(r.width)}x${Math.round(r.height)}`,
        links: [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"], meta[property="og:image"]')].map((n) => n.href || n.content).join(' '),
      }
    })
  const all = []
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme })
    for (const label of ['Coffee cherry', 'Kaffe green', 'Honey latte']) {
      await menuButton(page).click()
      await page.getByRole('button', { name: label }).click()
      await page.keyboard.press('Escape')
      await page.waitForTimeout(200)
      all.push(await look())
    }
  }
  expect(new Set(all.map((a) => a.fills)).size).toBeGreaterThanOrEqual(5)
  expect(new Set(all.map((a) => a.size)).size).toBe(1)
  expect(new Set(all.map((a) => a.links)).size).toBe(1)
  const manifest = await (await page.request.get(`${base}/manifest.webmanifest`)).json()
  for (const icon of manifest.icons) expect((await page.request.get(new URL(icon.src, `${base}/`).href)).ok(), icon.src).toBe(true)
  note(`logo ${all[0].size}; ${new Set(all.map((a) => a.fills)).size} colourings; icons ${manifest.icons.map((i) => i.src).join(', ')}`)
})

// Found by the design review (t_34a53087): the ring is drawn on the transparent date input, so nothing shows.
test('V9 keyboard focus is visible on the Roast date field', async ({ page }) => {
  await start(page)
  if (wide(page)) await visible(page.getByRole('button', { name: /^All details/ })).click()
  else await page.getByTestId('tile-coffee').click()
  const dialog = page.getByRole('dialog').first()
  await expect(dialog).toBeVisible()
  const onDate = () => page.evaluate(() => document.activeElement?.type === 'date')
  for (let i = 0; i < 60 && !(await onDate()); i++) await page.keyboard.press('Tab')
  expect(await onDate(), 'the Roast date field is reachable by Tab').toBe(true)
  await page.waitForTimeout(400)
  const box = await page.evaluate(() => {
    const r = document.activeElement.closest('label').getBoundingClientRect()
    return { x: r.x - 6, y: r.y - 6, width: r.width + 12, height: r.height + 12 }
  })
  const shot = () => page.screenshot({ clip: box, animations: 'disabled', caret: 'hide' })
  const focused = await shot()
  await test.info().attach('date-focused', { body: focused, contentType: 'image/png' })
  await page.evaluate(() => document.activeElement.blur())
  await page.waitForTimeout(200)
  const blurred = await shot()
  await test.info().attach('date-blurred', { body: blurred, contentType: 'image/png' })
  expect(focused.equals(blurred), 'focused and not focused look the same').toBe(false)
})
