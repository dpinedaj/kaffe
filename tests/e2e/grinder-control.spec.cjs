/**
 * "Your setting" (t_fdc0e2b0): type, press, Use / Restore, reload, a saved coffee, Kitchen setup, a lesson from a
 * sour cup and Spanish. Example grinders from the public catalogue.
 *
 *   factory-e2e /home/daniel/dev/kaffe grinder-control
 */
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const path = require('node:path')
const { appURL } = require('./run-build.cjs')

let base
test.beforeAll(async () => {
  test.setTimeout(180_000)
  base = await appURL()
})

const visible = (l) => l.filter({ visible: true }).first()
const control = (page) => visible(page.getByTestId('grind-setting'))
const field = (page) => control(page).getByRole('spinbutton')
const shot = (page, name) => page.screenshot({ path: path.resolve(__dirname, `../../qa-artifacts/grind-${name}-${test.info().project.name}.png`) })
const desk = (page) => (page.viewportSize()?.width ?? 0) >= 1024

async function seed(page, extra = {}) {
  await page.addInitScript((data) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v)
  }, { 'kaffe.mode': 'brew', 'kaffe.welcomed': '1', 'kaffe.locale': 'en', ...extra })
  await page.goto(base)
  await expect(visible(page.getByRole('button', { name: /Start|Empezar|Iniciar/ }))).toBeVisible()
}
/** Opens the Grind sheet where there is one; the computer shows the card. */
async function openGrind(page) {
  if (!desk(page)) await page.getByTestId('tile-grind').click()
}
/** The big number: the sheet's headline, or the card's. */
const head = (page, text) => expect(visible(page.getByText(text, { exact: true }))).toBeVisible()
const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
/** The same view with the tablet or phone turned sideways, then upright again. */
async function sideways(page, check) {
  if (test.info().project.name === 'desktop') return
  const upright = page.viewportSize()
  await page.setViewportSize({ width: upright.height, height: upright.width })
  await page.reload()
  await openGrind(page)
  await check()
  await noSideScroll(page)
  await shot(page, 'sideways')
  await page.setViewportSize(upright)
  await page.reload()
}

test('no grinder says to choose one', async ({ page }) => {
  await seed(page)
  await openGrind(page)
  await expect(visible(page.getByText('Choose your grinder to get its number.'))).toBeVisible()
  await expect(page.getByTestId('grind-setting')).toHaveCount(0)
  await shot(page, 'no-grinder')
})

test('type, press, use, restore; it survives reload, Kitchen setup and a saved coffee', async ({ page }) => {
  await seed(page, {
    'kaffe.grinder': 'comandante-c40',
    'kaffe.coffees.v1': JSON.stringify([{ id: 'c1', name: 'Example bag', bag: { roastStyle: 'medium', process: 'washed', flavors: [] }, createdAt: '2026-12-01T00:00:00Z', last: { method: 'v60', grinderId: 'comandante-c40', grinderOffset: -2 } }]),
  })
  await openGrind(page)
  const kaffe = Number(await field(page).inputValue())
  await expect(control(page)).toContainText('Kaffe’s number. If another one works on your grinder, set it here.')
  await shot(page, 'kaffe')

  await control(page).getByRole('button', { name: `One click coarser, to ${kaffe + 1}` }).click()
  await expect(field(page)).toHaveValue(String(kaffe + 1))
  await expect(control(page)).toContainText(`Kaffe suggests ${kaffe}.`)
  await field(page).fill('40')
  await field(page).press('Enter')
  await expect(control(page)).toContainText(/Past the usual V60 range, \d+–\d+/)
  await head(page, '40 clicks')
  await shot(page, 'past')
  await field(page).fill('abc')
  await field(page).press('Enter')
  await expect(field(page)).toHaveValue('40')
  await field(page).press('ArrowDown')
  await expect(field(page)).toHaveValue('39')

  // The steps show the same number.
  if (!desk(page)) await page.keyboard.press('Escape')
  if (desk(page)) await expect(visible(page.getByText(/\(39 clicks\)/))).toBeVisible()
  else await expect(page.getByTestId('tile-grind')).toContainText(`39 clicks`)
  if (!desk(page)) await expect(page.getByTestId('tile-grind-note')).toHaveText(`Yours · Kaffe ${kaffe}`)
  await openGrind(page)

  await control(page).getByRole('button', { name: `Use ${kaffe}` }).click()
  await expect(field(page)).toHaveValue(String(kaffe))
  await expect(control(page)).toContainText(`Back to Kaffe’s ${kaffe}.`)
  await shot(page, 'undone')
  await control(page).getByRole('button', { name: 'Restore 39' }).click()
  await expect(field(page)).toHaveValue('39')
  await shot(page, 'yours')
  await noSideScroll(page)

  await page.reload()
  await openGrind(page)
  await expect(field(page)).toHaveValue('39')
  await sideways(page, () => expect(field(page)).toHaveValue('39'))

  // The saved coffee carries an old offset: it does not replace the saved setting.
  await page.reload()
  if (!desk(page)) await page.getByTestId('tile-coffee').click()
  await visible(page.getByRole('button', { name: /My coffees/ })).click()
  await visible(page.getByRole('button', { name: 'Use', exact: true })).click()
  await page.reload()
  await openGrind(page)
  await expect(field(page)).toHaveValue('39')

  // Kitchen setup has the same control.
  await page.reload()
  if (desk(page)) await page.evaluate(() => window.scrollTo(0, 0))
  if (desk(page)) {
    await visible(page.getByRole('button', { name: /^(More|Menu)/ })).click()
    await visible(page.getByText('Kitchen setup')).click()
  } else await page.getByTestId('tile-kitchen').click()
  const dialog = page.getByRole('dialog', { name: 'Kitchen setup' })
  await expect(dialog.getByRole('spinbutton', { name: 'Your grinder setting, in clicks' })).toHaveValue('39')
  await shot(page, 'kitchen')
})

test('the burr-safe stop turns − off', async ({ page }) => {
  await seed(page, { 'kaffe.grinder': 'timemore-c3s-pro' })
  await openGrind(page)
  await field(page).fill('1')
  await field(page).press('Enter')
  const stop = await field(page).inputValue()
  await expect(control(page)).toContainText(`${stop} is the finest safe setting`)
  await expect(control(page).getByRole('button', { name: /^One click finer/ })).toBeDisabled()
  await shot(page, 'minimum')
})

for (const [locale, line, tile] of [
  ['en', (n) => `For this coffee, turn to ${n}: the last cup tasted sour.`, (n) => `Last cup sour · yours ${n}`],
  ['es', (n) => `Para este café, gira a ${n}: la última taza salió ácida.`, (n) => `Última taza ácida · tuyo ${n}`],
]) {
  test(`a sour cup moves the big number and says why, on the card and the dial-in sheet (${locale})`, async ({ page }) => {
    const cup = { at: '2026-12-30T08:00:00Z', lot: 'coffee:c1', method: 'v60', recipe: 'V60', doseG: 15, waterG: 250, ratio: 16.7, grind: 'medium-coarse', setting: 22, modelAt: 22, grindModel: 2, grinderId: 'comandante-c40', taste: { balance: 'sour', strength: 'right' } }
    await seed(page, {
      'kaffe.locale': locale,
      'kaffe.grinder': 'comandante-c40',
      'kaffe.grinderCorrection.v2': JSON.stringify({ 'comandante-c40': { d: 2 } }),
      'kaffe.coffees.v1': JSON.stringify([{ id: 'c1', name: 'Example bag', bag: { roastStyle: 'medium', process: 'washed', flavors: [] }, createdAt: '2026-12-01T00:00:00Z' }]),
      'kaffe.journal.v1': JSON.stringify([cup]),
    })
    if (!desk(page)) await page.getByTestId('tile-coffee').click()
    await visible(page.getByRole('button', { name: /My coffees|Mis cafés/ })).click()
    await visible(page.getByRole('button', { name: /^(Use|Usar)$/ })).click()
    await page.reload()
    // A reload drops the coffee in use: pick it again.
    if (!desk(page)) await page.getByTestId('tile-coffee').click()
    await visible(page.getByRole('button', { name: /My coffees|Mis cafés/ })).click()
    await visible(page.getByRole('button', { name: /^(Use|Usar)$/ })).click()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    const yours = desk(page) ? Number(await field(page).inputValue()) : undefined
    if (!desk(page)) {
      await expect(page.getByTestId('tile-grind-note')).toHaveText(new RegExp(`${tile('\\d+')}`))
      await shot(page, `learned-tile-${locale}`)
    }
    await openGrind(page)
    const mine = yours ?? Number(await field(page).inputValue())
    await expect(control(page)).toContainText(line(mine - 1))
    await shot(page, `learned-${locale}`)
    await noSideScroll(page)
    await visible(page.getByRole('button', { name: /All cups|Todas las tazas/ })).click()
    await expect(visible(page.getByText(new RegExp(`(Go to|Ve a) ${mine - 1} (clicks|clics)`)))).toBeVisible()
    await shot(page, `dial-${locale}`)
  })
}
