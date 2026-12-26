// A finished roast in the Library: with no profile (no curve, a name) and without first crack (card t_9bca6475).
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
  en: { now: 'Roast this now', none: 'No profile (clock only)', done: 'Done', stop: 'Stop listening', name: 'Roast', library: 'Library', fc: 'First crack', dtr: 'DTR', menu: 'More actions', absent: ['Open in Generate', 'Add to compare', 'Download', 'Brew with this', 'Use as base'] },
  es: { now: 'Tostar ahora', none: 'Sin perfil (solo reloj)', done: 'Listo', stop: 'Dejar de escuchar', name: 'Tueste', library: 'Biblioteca' },
}

async function open(page, locale) {
  await page.addInitScript((l) => {
    localStorage.setItem('kaffe.mode', 'roast')
    localStorage.setItem('kaffe.locale', l)
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream
  }, locale)
  await page.goto(base)
  await expect(page.getByTestId('chart-stage')).toBeVisible()
}

const tab = (page, name) => page.getByTestId('mode-bar').getByRole('tab', { name })
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kaffe.library.v1') || '[]'))
const primary = (page) => page.getByTestId('roast-primary').filter({ visible: true })
const button = (page, name) => page.getByRole('button', { name, exact: true }).filter({ visible: true })

async function library(page, w) {
  await tab(page, w.library).click()
  return page.getByTestId(page.viewportSize().width >= 1024 ? 'library-layer' : 'library-sheet')
}

/** Start and Charge, then finish without marking first crack. */
async function roastWithoutCrack(page, w, shot) {
  await primary(page).click()
  await primary(page).click()
  await page.waitForTimeout(1200)
  if (shot) await page.screenshot({ path: shot })
  await button(page, w.done).click()
}

async function checkRow(page, w, shot, info) {
  const lib = await library(page, w)
  const row = lib.getByTestId('library-row')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText(w.name)
  await page.screenshot({ path: path.join(ROOT, 'qa-artifacts/roast-finish', `${info.project.name}-${shot}.png`) })
  return row
}

for (const locale of ['en', 'es']) {
  const w = WORDS[locale]
  for (const afterPlan of [false, true]) {
    test(`${locale}: no profile ${afterPlan ? 'picked after a plan' : 'and no plan'}: a named entry with no curve, no first crack, no DTR`, async ({ page }, info) => {
      await open(page, locale)
      if (afterPlan) {
        await button(page, w.now).first().click()
        await page.getByTestId('profile-picker').filter({ visible: true }).click()
        await page.getByTestId('profile-option').filter({ hasText: w.none }).click()
      } else {
        await tab(page, locale === 'en' ? 'Live' : /vivo/i).click()
      }
      await roastWithoutCrack(page, w)

      const [item, ...rest] = await stored(page)
      expect(rest).toEqual([])
      expect(item).toMatchObject({ kproText: '', curveName: w.name })
      expect(item.roasts).toHaveLength(1)
      expect(item.roasts[0].endS).toBeGreaterThan(0)
      expect(item.roasts[0]).not.toHaveProperty('fcS')
      expect(item.roasts[0]).not.toHaveProperty('dtr')

      const row = await checkRow(page, w, `${locale}-noprofile-${afterPlan ? 'after-plan' : 'fresh'}`, info)
      // Nothing that needs a curve is offered.
      await expect(row.getByRole('button', { name: w.now })).toHaveCount(0)
      if (locale === 'en') {
        await row.getByRole('button', { name: w.menu }).click()
        for (const name of w.absent) await expect(row.getByRole('button', { name })).toHaveCount(0)
        await row.getByRole('button', { name: w.menu }).click()
      }
      await row.getByRole('button', { name: new RegExp(`: ${w.name}$`) }).click()
      const detail = page.getByTestId('library-detail').filter({ visible: true })
      await expect(detail).toContainText(w.name)
      await expect(detail).not.toContainText(/DTR|0:00|\b0(\.0)?%/)
      await page.screenshot({ path: path.join(ROOT, 'qa-artifacts/roast-finish', `${info.project.name}-${locale}-detail-${afterPlan ? 'after-plan' : 'fresh'}.png`) })
    })
  }

  test(`${locale}: a planned roast finished without first crack keeps its curve`, async ({ page }, info) => {
    await open(page, locale)
    await button(page, w.now).first().click()
    await roastWithoutCrack(page, w, path.join(ROOT, 'qa-artifacts/roast-finish', `${info.project.name}-${locale}-charged.png`))
    await page.screenshot({ path: path.join(ROOT, 'qa-artifacts/roast-finish', `${info.project.name}-${locale}-finished.png`) })
    const [item] = await stored(page)
    expect(item.kproText).toContain('roast_profile:')
    expect(item.roasts[0]).not.toHaveProperty('fcS')
    expect(item.roasts[0]).not.toHaveProperty('dtr')
    const lib = await library(page, w)
    await expect(lib.getByTestId('library-row')).toHaveCount(1)
    await page.reload()
    expect(await stored(page)).toHaveLength(1)
  })

  test(`${locale}: Stop listening stores nothing`, async ({ page }) => {
    await open(page, locale)
    await button(page, w.now).first().click()
    await primary(page).click()
    await primary(page).click()
    await button(page, w.stop).click()
    expect(await stored(page)).toEqual([])
  })
}

test('one plan roasted twice, more than a second apart, is one entry with its bean, kept after Save to library and a reload', async ({ page }) => {
  const w = WORDS.en
  await open(page, 'en')
  await button(page, w.now).first().click()
  await roastWithoutCrack(page, w)
  await tab(page, 'Plan').click()
  await page.waitForTimeout(1100)
  await button(page, w.now).first().click()
  await button(page, 'New roast').click()
  await roastWithoutCrack(page, w)
  let items = await stored(page)
  expect(items).toHaveLength(1)
  expect(items[0].roasts).toHaveLength(2)
  await tab(page, 'Plan').click()
  await button(page, 'Save to library').first().click()
  await page.reload()
  items = await stored(page)
  expect(items.flatMap((i) => i.roasts ?? [])).toHaveLength(2)
})

test('a full disk says the roast was not saved', async ({ page }) => {
  const w = WORDS.en
  await open(page, 'en')
  await page.evaluate(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'kaffe.library.v1') throw new DOMException('full', 'QuotaExceededError')
      return set.call(this, key, value)
    }
  })
  await button(page, w.now).first().click()
  await roastWithoutCrack(page, w)
  await expect(page.getByRole('alert').filter({ visible: true })).toContainText('could not be saved')
})
