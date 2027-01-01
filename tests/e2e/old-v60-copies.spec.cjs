/**
 * QA journeys: recipe copies made by the real Kaffe 1.7.0 follow their own text (build t_8f28b11d).
 *
 * The fixtures in fixtures/v60-copies-1.7.0/ are what 1.7.0 itself stored after "Duplicate to my recipes" > Create
 * on a made-up, default setup, in English and in Spanish. They hold no personal data.
 */
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { appURL } = require('./run-build.cjs')

const KEY = 'kaffe.brew.mine.v1'
const L = {
  en: { recipes: /^\d+ recipes/, start: 'Start', jump: 'Jump here', swirl: 'Swirl', centre: 'Steady centre pour', centreTip: 'Keep a steady stream in the middle of the bed, away from the edges.' },
  es: { recipes: /^\d+ recetas/, start: 'Iniciar', jump: 'Saltar aquí', swirl: 'Swirl (girar)', centre: 'Vertido constante al centro', centreTip: 'Mantén un chorro constante en el centro de la cama, lejos de los bordes.' },
}

let base
test.beforeAll(async () => {
  test.setTimeout(180_000)
  base = await appURL()
})

const fixture = (name) => JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/v60-copies-1.7.0', `${name}.json`), 'utf8')))

async function open(page, locale, mine) {
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.addInitScript(
    ([l, key, value]) => {
      if (sessionStorage.getItem('qa.seeded')) return
      sessionStorage.setItem('qa.seeded', '1')
      for (const [k, v] of [['mode', 'brew'], ['locale', l], ['welcomed', '1']]) localStorage.setItem('kaffe.' + k, v)
      if (value) localStorage.setItem(key, value)
    },
    [locale, KEY, mine],
  )
  await page.goto(base)
  return errors
}

/** Choose a recipe the way each screen offers it: the recipes sheet (computer) or the grid of all recipes. */
async function pick(page, locale, name) {
  if (page.viewportSize().width >= 1024) {
    await page.getByRole('button', { name: L[locale].recipes }).click()
    const sheet = page.getByRole('dialog')
    await sheet.locator('button').filter({ hasText: name }).last().click()
    await page.waitForTimeout(300)
    if (await sheet.count()) await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
  } else {
    // Phones have a "see all" button beside the recipe tabs; a tablet has it only when the tabs do not all fit.
    await expect(page.getByRole('tab').first()).toBeVisible()
    const all = page.locator('button[aria-controls="recipe-grid"]')
    if (await all.count()) {
      await all.click()
      await page.locator('#recipe-grid [data-recipe-card]').filter({ hasText: name }).first().click()
      await expect(all).toHaveAttribute('aria-expanded', 'false')
    } else {
      const tab = page.getByRole('tab', { name }).first()
      await tab.click()
      await expect(tab).toHaveAttribute('aria-selected', 'true')
    }
  }
}

async function startTimer(page, locale) {
  const starts = new RegExp(`^${L[locale].start}`)
  await page.getByRole('button', { name: starts }).filter({ visible: true }).first().click()
  const timer = page.getByRole('dialog').filter({ has: page.getByRole('timer') })
  await timer.getByRole('button', { name: L[locale].start, exact: true }).click()
  return timer
}

const step = (timer, title) => timer.locator('ol > li').filter({ has: timer.page().locator('button[aria-expanded]').filter({ hasText: title }) })

/** The step `title` as the current one, jumping to it when the clock is not there yet. */
async function current(timer, locale, title) {
  const card = step(timer, title)
  await expect(card).toHaveCount(1)
  const head = card.locator('button[aria-expanded]').first()
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click()
  const jump = card.getByRole('button', { name: L[locale].jump, exact: true })
  if (await jump.count()) await jump.click()
  await expect(card).toHaveClass(/ring-accent/)
  return card
}

const motionNames = (card) => card.getByRole('img').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))

async function shot(page, name) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) })
  await test.info().attach(name, { path: test.info().outputPath(`${name}.png`), contentType: 'image/png' })
}

// C1: [fixture, app language]
for (const [copy, app] of [['default-en', 'en'], ['default-es', 'es'], ['default-es', 'en'], ['default-en', 'es']]) {
  test(`C1 ${copy} copy, app in ${app}: Bloom 1 says not to swirl and shows no Swirl card`, async ({ page }) => {
    const stored = fixture(copy)
    const [recipe] = JSON.parse(stored)
    const errors = await open(page, app, stored)
    await pick(page, app, recipe.name)
    const timer = await startTimer(page, app)
    const card = await current(timer, app, 'Bloom 1')
    await expect(card).toContainText(copy.endsWith('-es') ? 'No gires.' : 'Do not swirl.')
    await shot(page, `c1-${copy}-app-${app}`)
    expect(await motionNames(card)).toEqual([L[app].centre])
    await expect(card).toContainText(L[app].centreTip)
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe(stored)
    expect(errors).toEqual([])
  })
}

// C2
for (const [copy, app, title] of [['hoffmann-en', 'en', 'Bloom'], ['hoffmann-es', 'es', 'Bloom'], ['rao-en', 'en', 'Bloom + spin'], ['rao-es', 'es', 'Bloom + giro']]) {
  test(`C2 ${copy} copy keeps its Swirl card and is stored unchanged`, async ({ page }) => {
    const stored = fixture(copy)
    const [recipe] = JSON.parse(stored)
    const errors = await open(page, app, stored)
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe(stored)
    await pick(page, app, recipe.name)
    const timer = await startTimer(page, app)
    const card = await current(timer, app, title)
    await shot(page, `c2-${copy}`)
    expect(await motionNames(card)).toEqual([L[app].swirl])
    await page.reload()
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe(stored)
    expect(errors).toEqual([])
  })
}

// C3
for (const app of ['en', 'es']) {
  const fast = app === 'es' ? ['Centro rápido', 'en círculos pequeños al centro'] : ['Fast centre', 'in small circles in the centre']
  for (const source of ['built-in', 'copy']) {
    test(`C3 ${app} ${source} "${fast[0]}": the text and the card agree`, async ({ page }) => {
      const stored = source === 'copy' ? fixture(`default-${app}`) : null
      await open(page, app, stored)
      await pick(page, app, stored ? JSON.parse(stored)[0].name : /Double bloom/)
      const card = await current(await startTimer(page, app), app, fast[0])
      await expect(card).toContainText(fast[1])
      await shot(page, `c3-fast-${source}-${app}`)
      expect(await motionNames(card)).toEqual([L[app].centre])
      await expect(card).toContainText(L[app].centreTip)
      await expect(card).not.toContainText(/do not circle|no hagas círculos/i)
    })
  }

  test(`C3 ${app} Chad one pour still says no circles`, async ({ page }) => {
    await open(page, app, null)
    await pick(page, app, /One-pour cent/)
    const title = app === 'es' ? 'Vertido al centro' : 'Centre pour'
    const card = await current(await startTimer(page, app), app, title)
    await expect(card).toContainText(app === 'es' ? 'Sin espirales ni círculos.' : 'No spirals, no circles.')
    await shot(page, `c3-chad-${app}`)
    expect(await motionNames(card)).toEqual([L[app].centre])
    await expect(card).toContainText(L[app].centreTip)
  })
}
