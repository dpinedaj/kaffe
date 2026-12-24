/**
 * QA journeys: the screen stays on during a brew (build t_cf458cd3), on computer, tablet and phone.
 *
 *   factory-e2e /home/daniel/dev/kaffe          builds the app and serves it itself
 *   QA_BASE_URL=http://127.0.0.1:<port> ...     runs against an app that is already served
 *
 * The browser's own navigator.wakeLock is WRAPPED: every lock below is a real WakeLockSentinel. Stand-ins
 * are used only for what a test browser cannot produce: a refusal, a slow answer, a release by the system,
 * a hidden page (headless Chromium stays "visible") and a browser without the API.
 * None of this shows that a real iPhone or Android screen stays lit.
 */
// The toolkit's Playwright, not the project's own copy (two copies cannot run together).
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

// The toolkit serves the project folder as static files, which a Vite app is not: build and preview it.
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
// Real browsers give the wake lock without asking; headless Chromium denies it unless it is granted.
test.beforeEach(({ context }) => context.grantPermissions(['screen-wake-lock'], { origin: base }))

function wrapWakeLock() {
  const q = { requests: 0, sentinels: [], released: 0, maxHeld: 0, refuse: false, gate: null, open: null, errors: [] }
  window.__qa = q
  q.held = () => q.sentinels.filter((s) => !s.released).length
  let state = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  q.hide = () => {
    state = 'hidden'
    q.sentinels.forEach((s) => s.release()) // as browsers do
    document.dispatchEvent(new Event('visibilitychange'))
  }
  q.show = () => {
    state = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
  }
  q.systemRelease = () => q.sentinels.forEach((s) => s.release())
  q.stall = () => (q.gate = new Promise((r) => (q.open = r)))
  if (!navigator.wakeLock) return
  const real = navigator.wakeLock.request.bind(navigator.wakeLock)
  navigator.wakeLock.request = async (type) => {
    q.requests++
    if (q.refuse) throw new DOMException('refused', 'NotAllowedError')
    if (q.gate) await q.gate
    try {
      const s = await real(type)
      q.sentinels.push(s)
      q.maxHeld = Math.max(q.maxHeld, q.held())
      s.addEventListener('release', () => q.released++)
      return s
    } catch (e) {
      q.errors.push(`${e.name}: ${e.message}`)
      throw e
    }
  }
}

const state = (page) =>
  page.evaluate(() => {
    const q = window.__qa
    return { requests: q.requests, granted: q.sentinels.length, released: q.released, held: q.held(), maxHeld: q.maxHeld, errors: q.errors }
  })
const held = (page, n) => expect.poll(async () => (await state(page)).held, { message: `locks held should be ${n}` }).toBe(n)
const run = (page, fn) => page.evaluate((f) => void window.__qa[f](), fn)
const dialog = (page) => page.getByRole('dialog')
const btn = (page, name) => dialog(page).getByRole('button', { name, exact: true })
const startBrew = (page) => page.getByRole('button', { name: /Start/ }).first()
const touch = (page) => dialog(page).getByRole('heading').first().click()
const note = (description) => test.info().annotations.push({ type: 'measured', description })

/** Welcome screen -> "I brew coffee" -> brew page, the way a new user arrives. */
async function toBrewPage(page, { clock = true, init = wrapWakeLock } = {}) {
  await page.addInitScript(init)
  if (clock) await page.clock.install()
  await page.goto(base + '/')
  await page.getByRole('button', { name: /I brew coffee/ }).click()
  await page.getByRole('button', { name: /Dial in every cup/ }).click()
  await expect(startBrew(page)).toBeVisible()
}
async function openTimer(page, opts) {
  await toBrewPage(page, opts)
  await startBrew(page).click()
  await expect(dialog(page).getByRole('timer')).toBeVisible()
}

test('core journey: welcome, brew, start, pause, resume, finish, close (real clock, real lock)', async ({ page }) => {
  await toBrewPage(page, { clock: false })
  expect((await state(page)).requests).toBe(0)
  await startBrew(page).click()
  await held(page, 1) // before Start
  await btn(page, 'Start').click()
  await expect(dialog(page).getByRole('timer')).not.toHaveText('0:00')
  await held(page, 1)
  await btn(page, 'Pause').click()
  await held(page, 1)
  await btn(page, 'Resume').click()
  await held(page, 1)
  await btn(page, 'Close').click()
  await held(page, 0)
  const s = await state(page)
  expect(s).toMatchObject({ requests: 1, granted: 1, released: 1, maxHeld: 1, errors: [] })
  note(`real sentinels: ${JSON.stringify(s)}`)
})

test('A1 finish the clock, then every way out releases: Close, Escape, Rate, Measure', async ({ page }) => {
  await openTimer(page)
  const outs = [
    () => btn(page, 'Close').click(),
    () => page.keyboard.press('Escape'),
    () => btn(page, '★ Rate').click(),
    () => btn(page, '◎ Measure').click(),
  ]
  for (const [i, out] of outs.entries()) {
    if (i) {
      await page.goto(base + '/')
      await startBrew(page).click()
    }
    await held(page, 1)
    await btn(page, 'Start').click()
    await page.clock.fastForward('06:00')
    await expect(btn(page, '★ Rate')).toBeVisible()
    await held(page, 1) // the clock ended: still held
    await out()
    await expect(page.getByRole('timer')).toHaveCount(0)
    await held(page, 0)
  }
})

test('A2 hiding and coming back takes it again, running and paused', async ({ page }) => {
  await openTimer(page)
  await btn(page, 'Start').click()
  for (const paused of [false, true]) {
    if (paused) await btn(page, 'Pause').click()
    await held(page, 1)
    const before = (await state(page)).granted
    await run(page, 'hide')
    await held(page, 0)
    await run(page, 'show')
    await held(page, 1)
    expect((await state(page)).granted).toBe(before + 1)
  }
})

test('A3 a system release is asked again; a refusal is retried on the next touch, with no loop', async ({ page }) => {
  await openTimer(page)
  await held(page, 1)
  await run(page, 'systemRelease')
  await expect.poll(async () => (await state(page)).granted).toBe(2)
  await held(page, 1)
  await page.evaluate(() => (window.__qa.refuse = true))
  await run(page, 'systemRelease')
  await held(page, 0)
  const asked = (await state(page)).requests
  await page.clock.fastForward('05:00')
  expect((await state(page)).requests).toBe(asked)
  await page.evaluate(() => (window.__qa.refuse = false))
  await touch(page)
  await held(page, 1)
})

test('A4 pause and clock end keep it; 10 untouched minutes on a stopped clock let go', async ({ page }) => {
  await openTimer(page)
  await btn(page, 'Start').click()
  await page.clock.fastForward('00:30')
  await btn(page, 'Pause').click()
  await page.clock.fastForward('09:50')
  await held(page, 1)
  await page.clock.fastForward('00:11')
  await held(page, 0) // paused and untouched for 10 minutes
  await touch(page)
  await held(page, 1)
  await btn(page, 'Resume').click()
  await page.clock.fastForward('06:00')
  await expect(btn(page, '★ Rate')).toBeVisible()
  await held(page, 1)
  await page.clock.fastForward('09:50')
  await held(page, 1)
  await page.clock.fastForward('00:11')
  await held(page, 0)
  await touch(page)
  await held(page, 1)
})

test('A5 a short pour-over never lets go while running', async ({ page }) => {
  await openTimer(page)
  await btn(page, 'Start').click()
  for (let i = 0; i < 8; i++) {
    await page.clock.fastForward('00:25')
    await held(page, 1)
  }
  expect((await state(page)).released).toBe(0)
})

test('A5 a long cold brew lets go after 10 untouched minutes while running', async ({ page }) => {
  await toBrewPage(page)
  if (page.viewportSize().width >= 1024) {
    const card = page.getByTestId('brewer-card')
    await card.getByRole('button', { name: /^All \d+/ }).click()
    await card.getByRole('dialog').getByRole('button', { name: 'Cold brew', exact: true }).click()
    await expect(card).toHaveAttribute('data-brewer', 'Cold brew')
  } else {
    await page.getByTestId('tile-brewer').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cold brew', exact: true }).click()
    await expect(page.getByTestId('tile-brewer')).toContainText('Cold brew')
  }
  await startBrew(page).click()
  await btn(page, 'Start').click()
  const total = (await dialog(page).getByText(/^of \d/).innerText()).replace('of ', '')
  const seconds = total.split(':').reduce((a, v) => a * 60 + Number(v), 0)
  expect(seconds).toBeGreaterThanOrEqual(12 * 3600)
  await page.clock.fastForward('09:50')
  await held(page, 1)
  await page.clock.fastForward('00:11')
  await held(page, 0)
  await expect(btn(page, 'Pause')).toBeVisible() // still running
  await touch(page)
  await held(page, 1)
  note(`cold brew clock ${total}`)
})

test('A6 without a wake lock the timer works, with no console errors', async ({ page }) => {
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await openTimer(page, { init: () => delete Navigator.prototype.wakeLock })
  expect(await page.evaluate(() => 'wakeLock' in navigator)).toBe(false)
  await btn(page, 'Start').click()
  await page.clock.fastForward('00:30')
  await expect(dialog(page).getByRole('timer')).toHaveText('0:30')
  await btn(page, 'Pause').click()
  await btn(page, 'Resume').click()
  await page.clock.fastForward('06:00')
  await btn(page, 'Close').click()
  await expect(page.getByRole('timer')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a refused lock at opening leaves a working timer and no page error', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openTimer(page, { init: `(${wrapWakeLock})(); window.__qa.refuse = true` })
  await btn(page, 'Start').click()
  await page.clock.fastForward('00:30')
  await expect(dialog(page).getByRole('timer')).toHaveText('0:30')
  await held(page, 0)
  await btn(page, 'Close').click()
  expect(errors).toEqual([])
})

test('B1 fast pause and resume never stacks or drops the lock', async ({ page }) => {
  await openTimer(page)
  await btn(page, 'Start').click()
  await page.clock.fastForward('00:05') // at 0:00 a pause shows "Start", not "Resume"
  for (let i = 0; i < 15; i++) {
    await btn(page, 'Pause').click()
    await btn(page, 'Resume').click()
  }
  await held(page, 1)
  expect((await state(page)).maxHeld).toBe(1)
  await btn(page, 'Close').click()
  await held(page, 0)
})

test('B2 closing while the request is still pending leaves no lock behind', async ({ page }) => {
  await toBrewPage(page)
  await run(page, 'stall')
  await startBrew(page).click()
  await btn(page, 'Start').click()
  await btn(page, 'Pause').click()
  await btn(page, 'Close').click()
  await run(page, 'open')
  await expect.poll(async () => (await state(page)).granted).toBe(1)
  await held(page, 0)
  // Open, close, open again before either answer arrives: exactly one lock, released by Close.
  await run(page, 'stall')
  await startBrew(page).click()
  await btn(page, 'Close').click()
  await startBrew(page).click()
  await run(page, 'open')
  await expect.poll(async () => (await state(page)).granted).toBe(3)
  await held(page, 1)
  await btn(page, 'Close').click()
  await held(page, 0)
})

test('B3 hiding the page in Prep, also after the idle release, takes it again', async ({ page }) => {
  await openTimer(page)
  await held(page, 1)
  await run(page, 'hide')
  await held(page, 0)
  await run(page, 'show')
  await held(page, 1)
  await page.clock.fastForward('10:01')
  await held(page, 0)
  await run(page, 'hide')
  await run(page, 'show')
  await held(page, 1)
  await expect(btn(page, 'Start')).toBeVisible()
  // Closed while hidden: coming back must not take one.
  await run(page, 'hide')
  await page.keyboard.press('Escape')
  const asked = (await state(page)).requests
  await run(page, 'show')
  expect((await state(page)).requests).toBe(asked)
  await held(page, 0)
})

test('B4 ten opens and closes leave no lock and no listener behind', async ({ page }) => {
  await toBrewPage(page)
  for (let i = 0; i < 10; i++) {
    await startBrew(page).click()
    await held(page, 1)
    await btn(page, 'Close').click()
    await held(page, 0)
  }
  const s = await state(page)
  expect(s).toMatchObject({ requests: 10, granted: 10, released: 10, maxHeld: 1 })
  await page.keyboard.press('Shift')
  await page.mouse.click(2, 200)
  await run(page, 'hide')
  await run(page, 'show')
  expect((await state(page)).requests).toBe(10)
})

test('R1 a live roast takes the lock, keeps it across hide/show, and Done releases it', async ({ page }) => {
  await page.addInitScript(wrapWakeLock)
  await page.clock.install()
  await page.goto(base + '/')
  await page.getByRole('button', { name: /I roast too/ }).click()
  await page.getByRole('button', { name: 'Start roasting' }).click()
  await page.getByRole('button', { name: /Dial in every cup/ }).click()
  await page.getByRole('button', { name: 'Roast this now' }).filter({ visible: true }).first().click()
  const primary = page.getByTestId('roast-primary').filter({ visible: true }).first()
  await expect(primary).toBeVisible()
  expect((await state(page)).requests).toBe(0)
  await primary.click() // Start
  await held(page, 1)
  await run(page, 'hide')
  await held(page, 0)
  await run(page, 'show')
  await held(page, 1)
  await primary.click() // Charge
  await page.clock.fastForward('05:00')
  await primary.click() // Mark first crack
  await page.clock.fastForward('01:00')
  await held(page, 1)
  await primary.click() // Done
  await held(page, 0)
  note(`roast lock: ${JSON.stringify(await state(page))}`)
})
