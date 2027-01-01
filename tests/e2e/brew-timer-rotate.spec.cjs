/**
 * QA journeys (t_4b8d0d82): the brew timer survives rotation and resizing, keeps its sound, and
 * "Drawdown done" and the saved scale numbers follow the clock. Version 1.6.1.
 *
 *   factory-e2e /home/daniel/dev/kaffe          uses the run's own build (run-build.cjs)
 *   QA_BASE_URL=http://127.0.0.1:<port> ...     runs against an app that is already served
 *
 * AudioContext, speech and the wake lock are the browser's own, only WRAPPED to count calls. The scale is
 * the app's simulated one (?scale=sim). A test browser is not a real iPad.
 */
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')

const { appURL } = require('./run-build.cjs')

let base

test.beforeAll(async () => {
  test.setTimeout(180_000)
  base = await appURL()
})
test.describe.configure({ timeout: 90_000 })
test.beforeEach(({ context }) => context.grantPermissions(['screen-wake-lock'], { origin: base }))

function instrument() {
  const q = { locks: [], ctx: [], tones: [], spoken: 0, cancels: 0, clocks: [] }
  window.__qa = q
  if (navigator.wakeLock) {
    const real = navigator.wakeLock.request.bind(navigator.wakeLock)
    navigator.wakeLock.request = async (type) => {
      const lock = await real(type)
      q.locks.push(lock)
      return lock
    }
  }
  const Real = window.AudioContext
  window.AudioContext = class extends Real {
    constructor() {
      super()
      q.ctx.push(this)
    }
  }
  const start = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (...a) {
    q.tones.push({ f: this.frequency.value, state: this.context.state })
    return start.apply(this, a)
  }
  if (window.speechSynthesis) {
    const speak = speechSynthesis.speak.bind(speechSynthesis)
    const cancel = speechSynthesis.cancel.bind(speechSynthesis)
    speechSynthesis.speak = (u) => (u.text.trim() && q.spoken++, speak(u))
    speechSynthesis.cancel = () => (q.cancels++, cancel())
  }
  // Every value the clock ever shows, including any between two renders.
  new MutationObserver(() => {
    const t = document.querySelector('[role=timer]')
    if (t && q.clocks[q.clocks.length - 1] !== t.textContent) q.clocks.push(t.textContent)
  }).observe(document, { subtree: true, childList: true, characterData: true })
}

const visible = (l) => l.filter({ visible: true })
const dialog = (page) => page.getByRole('dialog').filter({ has: page.getByRole('timer') })
const button = (page, name) => dialog(page).getByRole('button', { name, exact: true })
const clock = (page) => dialog(page).getByRole('timer')
const secs = (text) => text.split(':').reduce((a, n) => a * 60 + Number(n), 0)
const now = async (page) => secs(await clock(page).textContent())
const state = (page) =>
  page.evaluate(() => {
    const q = window.__qa
    return { held: q.locks.filter((l) => !l.released).length, locks: q.locks.length, ctx: q.ctx.map((c) => c.state), tones: q.tones, spoken: q.spoken, cancels: q.cancels, clocks: q.clocks }
  })

/* The installed clock also follows real time. With `still`, it is paused once the timer is open, so that only the
   test moves it and a slow computer cannot carry the clock past the next step. */
async function openTimer(page, size, { fake = true, sim = false, voice = false, still = false } = {}) {
  await page.setViewportSize(size)
  await page.addInitScript((v) => {
    localStorage.setItem('kaffe.mode', 'brew')
    localStorage.setItem('kaffe.welcomed', '1')
    localStorage.setItem('kaffe.locale', 'en')
    if (v) localStorage.setItem('kaffe.timer.voice', 'on')
  }, voice)
  await page.addInitScript(instrument)
  if (fake) await page.clock.install({ time: new Date('2026-12-24T12:00:00Z') })
  await page.goto(`${base}/${sim ? '?scale=sim' : ''}`)
  // V60 is the default brewer; its second step starts at 0:45.
  await visible(page.getByRole('button', { name: /Start/ })).first().click()
  await expect(clock(page)).toBeVisible()
  await clock(page).evaluate((el) => el.setAttribute('data-first', ''))
  if (still) await page.clock.pauseAt(new Date('2026-12-24T13:00:00Z'))
}

const P = { width: 834, height: 1194 }
const L = { width: 1194, height: 834 }
const SCREENS = {
  tablet: [P, L],
  phone: [{ width: 412, height: 915 }, { width: 915, height: 412 }],
  computer: [{ width: 1280, height: 720 }, { width: 900, height: 720 }],
}

/** The settings and state a rotation must not change. */
const snapshot = async (page) => ({
  buttons: await dialog(page).locator('button[aria-pressed]').evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label') ?? e.textContent}=${e.getAttribute('aria-pressed')}`)),
  large: await clock(page).evaluate((el) => getComputedStyle(el).fontSize),
  drawdown: await dialog(page).getByTestId('drawdown-done').allTextContents(),
  current: await dialog(page).locator('li.ring-accent > button').allTextContents().then((a) => a.map((s) => s.replace(/(\d+:\d\d\s*left|left\s*\d+:\d\d).*/i, '').slice(0, 12))),
})

/** After a resize, the clock reading must settle: two equal reads (max 10 s), so that a slow
 *  machine does not race the real-time clock between the resize and the state assertions. */
async function settled(page, label) {
  let previous = null
  await expect.poll(async () => {
    const read = await now(page)
    const stable = previous !== null && read === previous
    previous = read
    return stable
  }, { timeout: 10_000, message: label }).toBe(true)
}

/** Turns or resizes there and back: same DOM node, same state, lock held, clock not behind. */
async function turn(page, [a, b], label, info) {
  const before = await snapshot(page)
  const at = await now(page)
  for (const size of [b, a]) {
    await page.setViewportSize(size)
    await settled(page, label)
    await expect(clock(page), label).toHaveAttribute('data-first', '')
    await expect(clock(page), label).toBeVisible()
    expect(await now(page), label).toBeGreaterThanOrEqual(at)
    expect(await snapshot(page), label).toEqual(before)
    await expect.poll(async () => (await state(page)).held, label).toBe(1)
    await info.attach(`${label} ${size.width}x${size.height}`, { body: await page.screenshot(), contentType: 'image/png' })
  }
}

for (const [kind, sizes] of Object.entries(SCREENS))
  test(`${kind}: before Start, running, last 10 s, paused and end card survive ${sizes.map((s) => `${s.width}x${s.height}`).join(' <-> ')}`, async ({ page }, info) => {
    await openTimer(page, sizes[0], { still: true })
    // Settings changed from their defaults, so that losing them shows.
    await button(page, 'Show timer options and recipe notes').click()
    await button(page, 'Large type').click()
    await button(page, 'High contrast').click()
    await button(page, 'Sound on').click()
    await turn(page, sizes, 'before Start', info)
    await expect(clock(page)).toHaveText('0:00')

    await button(page, 'Start').click()
    await page.clock.runFor(12_000)
    await turn(page, sizes, 'running', info)
    await page.clock.runFor(26_000) // 0:38, seven seconds before the 0:45 step
    await expect(clock(page)).toHaveClass(/text-red/)
    await turn(page, sizes, 'last 10 s', info)

    await button(page, 'Pause').click()
    const paused = await clock(page).textContent()
    await page.clock.runFor(20_000)
    await turn(page, sizes, 'paused', info)
    await expect(clock(page)).toHaveText(paused)
    await expect(button(page, 'Resume')).toBeVisible()

    await button(page, 'Resume').click()
    await page.clock.fastForward('05:00')
    await expect(button(page, 'Again')).toBeVisible()
    await dialog(page).getByTestId('drawdown-done').first().click()
    await turn(page, sizes, 'end card', info)

    const s = await state(page)
    const shown = s.clocks.map(secs)
    expect(shown, 'the clock never went back').toEqual([...shown].sort((x, y) => x - y))
    await button(page, 'Close').click()
    await expect.poll(async () => (await state(page)).held).toBe(0)
  })

for (const tab of ['Rate', 'Measure'])
  test(`the ${tab} sheet survives turning the tablet`, async ({ page }) => {
    await openTimer(page, P)
    await button(page, 'Start').click()
    await page.clock.fastForward('05:00')
    await dialog(page).getByRole('button', { name: new RegExp(`${tab}$`) }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet).toHaveCount(1)
    await sheet.evaluate((el) => el.setAttribute('data-first', ''))
    const text = await sheet.textContent()
    for (const size of [L, P]) {
      await page.setViewportSize(size)
      await expect(sheet).toHaveAttribute('data-first', '')
      await expect(sheet).toHaveText(text)
    }
  })

/* Real clock, real AudioContext. The second case redraws the page without changing layout, so that
   a lost sound shows apart from a lost timer. */
for (const [name, other] of [['rotations', L], ['a narrower window in the same layout', { width: 700, height: 1194 }]])
test(`the page keeps starting tones and speaking after ${name} and Pause/Start; closing closes the audio`, async ({ page }, info) => {
  test.setTimeout(150_000)
  await openTimer(page, P, { fake: false, voice: true })
  await button(page, 'Start').click()
  await page.waitForTimeout(3000)
  for (const size of [other, P]) await page.setViewportSize(size)
  await button(page, 'Pause').click()
  await button(page, 'Resume').click()
  for (const size of [other, P, other]) await page.setViewportSize(size)
  const before = await state(page)
  await expect.poll(async () => now(page), { timeout: 60_000, intervals: [500] }).toBeGreaterThanOrEqual(46)
  const after = await state(page)
  const played = after.tones.slice(before.tones.length)
  info.annotations.push({ type: 'tones', description: JSON.stringify({ played, ctx: after.ctx, spoken: [before.spoken, after.spoken] }) })
  console.log('TONES', info.project.name, JSON.stringify({ played, ctx: after.ctx, spoken: [before.spoken, after.spoken], cancels: after.cancels }))
  expect(played.map((t) => t.f)).toEqual([660, 660, 660, 880])
  expect(played.every((t) => t.state === 'running')).toBe(true)
  expect(after.ctx).toEqual(['running'])
  expect(after.spoken).toBeGreaterThan(before.spoken)
  expect(after.cancels).toBe(0)
  await button(page, 'Close').click()
  await expect.poll(async () => (await state(page)).ctx).toEqual(['closed'])
  expect((await state(page)).cancels).toBeGreaterThan(0)
})

test('a whole brew with a turn in every step: every beep, the end chime and every voice cue', async ({ page }) => {
  await openTimer(page, P, { voice: true })
  await button(page, 'Start').click()
  for (let i = 0; i < 3; i++) {
    await page.clock.runFor(20_000)
    await page.setViewportSize(L)
    await page.clock.runFor(20_000)
    await page.setViewportSize(P)
    await page.clock.runFor(i < 2 ? 5_000 : 25_000)
  }
  await expect(button(page, 'Again')).toBeVisible()
  const s = await state(page)
  // Steps at 0:00, 0:45, 1:30 and 2:30 ("Finish"), a three-beep countdown before the last three, then the double end chime.
  expect(s.tones.map((t) => t.f)).toEqual([880, 660, 660, 660, 880, 660, 660, 660, 880, 660, 660, 660, 880, 880, 880])
  expect(s.tones.every((t) => t.state === 'running')).toBe(true)
  expect(s.spoken).toBeGreaterThanOrEqual(5) // a cue still being spoken may be cancelled by the next one
})

/* ---------- "Drawdown done" against the clock ---------- */

async function card(page, at) {
  const li = dialog(page).locator('li').filter({ has: page.getByText(at, { exact: true }) })
  const jump = li.getByRole('button', { name: 'Jump here' })
  if (!(await jump.isVisible())) await li.locator('button').first().click()
  await jump.click()
}
const drawdown = (page) => dialog(page).getByTestId('drawdown-done').first()
async function reveal(page) {
  if (!(await drawdown(page).isVisible())) await button(page, 'Expand all').click()
}
async function tap(page, info, label) {
  await reveal(page)
  const shown = await now(page)
  await drawdown(page).click()
  const text = await drawdown(page).textContent()
  const tapped = secs(/(\d+:\d\d)/.exec(text)[1])
  info.annotations.push({ type: 'tap', description: `${label}: clock ${shown}s, button "${text}"` })
  console.log('DRAW', info.project.name, `${label}: clock ${shown}s, tap ${tapped}s`)
  expect(Math.abs(tapped - shown), label).toBeLessThanOrEqual(1)
}
const to = async (page, at) => page.clock.runFor((at - (await now(page))) * 1000)

const CASES = {
  'no jump': async (page, info) => {
    await to(page, 130)
    await tap(page, info, 'no jump')
  },
  'jump forward': async (page, info) => {
    await to(page, 47)
    await card(page, '1:30')
    await to(page, 123)
    await tap(page, info, 'jump forward')
  },
  'jump back': async (page, info) => {
    await to(page, 140)
    await tap(page, info, 'before the jump back')
    await card(page, '0:45')
    await button(page, 'Expand all').click()
    await expect(drawdown(page)).toHaveCount(0)
    await to(page, 128)
    await reveal(page)
    await expect(drawdown(page), 'the tap from the dropped part is gone').not.toContainText(/\d:\d\d/)
    await tap(page, info, 'jump back')
  },
  'two jumps': async (page, info) => {
    await to(page, 20)
    await card(page, '1:30')
    await page.clock.runFor(4000)
    await card(page, '0:45')
    await page.clock.runFor(8000)
    await card(page, '1:30')
    await to(page, 135)
    await tap(page, info, 'two jumps')
  },
  'jump while paused': async (page, info) => {
    await to(page, 20)
    await button(page, 'Pause').click()
    await page.clock.runFor(30_000)
    await card(page, '1:30')
    await page.clock.runFor(30_000)
    await expect(clock(page)).toHaveText('1:30')
    await button(page, 'Resume').click()
    await to(page, 125)
    await tap(page, info, 'jump while paused')
  },
  'tap while paused': async (page, info) => {
    await to(page, 135)
    await button(page, 'Pause').click()
    await page.clock.runFor(45_000)
    await tap(page, info, 'tap while paused')
  },
  'tap after the end': async (page, info) => {
    await to(page, 10)
    await card(page, '1:30')
    await page.clock.fastForward('05:00')
    await reveal(page)
    // At the end the big clock holds the recipe's total and the line beside it counts the time over.
    const total = await now(page)
    const over = secs(/\+\s*(\d+:\d\d)/.exec(await clock(page).locator('..').textContent())[1])
    await drawdown(page).click()
    const text = await drawdown(page).textContent()
    console.log('DRAW', info.project.name, `after the end: total ${total}s + over ${over}s, button "${text}"`)
    expect(Math.abs(secs(/(\d+:\d\d)/.exec(text)[1]) - (total + over))).toBeLessThanOrEqual(1)
  },
}
for (const [name, run] of Object.entries(CASES))
  test(`Drawdown done matches the clock: ${name}`, async ({ page }, info) => {
    await openTimer(page, page.viewportSize())
    await button(page, 'Start').click()
    await run(page, info)
  })

/* ---------- Numbers saved to the brew log, simulated scale ---------- */

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kaffe.journal.v1') ?? 'null'))
const actualOf = (journal) => (Array.isArray(journal) ? journal : journal.entries)[0].actual

async function scaleBrew(page) {
  await page.clock.install({ time: new Date('2026-12-24T12:00:00Z') })
  // A brew goes to the log only with a saved coffee in use: one is stored, then picked through the app.
  await page.addInitScript(() => localStorage.setItem('kaffe.coffees.v1', JSON.stringify([{ id: 'qa-1', name: 'QA bag', bag: { roastStyle: 'medium', process: 'washed', flavors: [] }, createdAt: '2026-12-01T00:00:00.000Z' }])))
  await openTimer(page, P, { fake: false, sim: true })
  await button(page, 'Close').click()
  await page.getByTestId('tile-coffee').click()
  await page.getByRole('button', { name: /^My coffees/ }).click()
  await page.getByRole('button', { name: 'Use', exact: true }).click()
  while (await page.getByRole('dialog').count()) await page.keyboard.press('Escape')
  await visible(page.getByRole('button', { name: /Start/ })).first().click()
  await page.clock.pauseAt(new Date('2026-12-24T13:00:00Z'))
  await dialog(page).getByRole('button', { name: 'Connect scale' }).first().click()
  await page.clock.runFor(1000)
  await button(page, 'Start').click()
}
async function rate(page) {
  if (!(await dialog(page).getByRole('button', { name: /Rate$/ }).isVisible())) await button(page, 'Expand all').click()
  await dialog(page).getByRole('button', { name: /Rate$/ }).click()
  await expect.poll(async () => saved(page)).not.toBeNull()
  return actualOf(await saved(page))
}

test('simulated scale, no jump: the saved numbers', async ({ page }, info) => {
  await scaleBrew(page)
  await page.clock.runFor(240_000)
  const a = await rate(page)
  console.log('SCALE', info.project.name, 'nojump', JSON.stringify(a))
  // Recorded on 722a4e2 with the same script.
  expect(a.doseG).toBe(15)
  expect(Math.abs(a.waterG - 250)).toBeLessThanOrEqual(1)
  expect(Math.abs(a.timeS - 150)).toBeLessThanOrEqual(2) // the clock stops at the recipe's 2:30
})

test('simulated scale, jump back: nothing from the dropped part is saved', async ({ page }, info) => {
  await scaleBrew(page)
  await page.clock.runFor(100_000) // both pours are in: about 250 g
  await card(page, '0:45')
  await dialog(page).getByRole('button', { name: 'Tare', exact: true }).click()
  await page.clock.runFor(5000)
  const a = await rate(page)
  console.log('SCALE', info.project.name, 'jumpback', JSON.stringify(a))
  // Kept: the readings up to 0:45 (the 40 g bloom, plus under a second of the second pour) and about 0 g after the tare.
  expect(a.waterG).toBeGreaterThanOrEqual(39)
  expect(a.waterG).toBeLessThanOrEqual(52)
  expect(a.timeS).toBeLessThanOrEqual(52)
})

/* ---------- Changelog 1.6.1, the three small-polish lines ---------- */

test('changelog: tick follows the style when saving fails, "Why?" is 24 px, language buttons say which is chosen', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kaffe.mode', 'brew')
    localStorage.setItem('kaffe.welcomed', '1')
    localStorage.setItem('kaffe.learning', '1')
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
  })
  await page.goto(`${base}/`)
  const why = visible(page.getByRole('button', { name: 'Why?', exact: true })).first()
  await why.scrollIntoViewIfNeeded()
  const tall = await why.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2
    let n = 0
    for (let y = r.top - 30; y < r.bottom + 30; y += 0.5) if (document.elementFromPoint(x, y) === el) n += 0.5
    return n
  })
  expect(tall).toBeGreaterThanOrEqual(24)
  await visible(page.getByRole('button', { name: 'Menu', exact: true })).click()
  await page.getByRole('button', { name: 'Coffee cherry' }).click()
  await expect(page.getByRole('button', { name: 'Coffee cherry' })).toContainText('✓')
  await expect(page.locator('html')).toHaveAttribute('data-style', 'cherry')
  await expect(visible(page.getByRole('button', { name: 'EN', exact: true }))).toHaveAttribute('aria-pressed', 'true')
  await expect(visible(page.getByRole('button', { name: 'ES', exact: true }))).toHaveAttribute('aria-pressed', 'false')
  await visible(page.getByRole('button', { name: 'ES', exact: true })).click()
  await expect(visible(page.getByRole('button', { name: 'ES', exact: true }))).toHaveAttribute('aria-pressed', 'true')
})
