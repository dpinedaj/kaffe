/**
 * A coffee's offset saved up to 1.9 stays with it after a brew on a second grinder. Bag B stores 0,
 * so the offset is never copied to the grinder itself. Example grinders from the public catalogue.
 *
 *   factory-e2e . grinder-two-mills
 */
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const path = require('node:path')
const { appURL } = require('./run-build.cjs')

let base
test.beforeAll(async () => {
  test.setTimeout(180_000)
  base = await appURL()
})
test.use({ actionTimeout: 10_000, serviceWorkers: 'block' })

const visible = (l) => l.filter({ visible: true }).first()
const start = (page) => visible(page.getByRole('button', { name: /^Start/ }))

async function closeSheets(page) {
  for (let i = 0; i < 3 && (await page.getByRole('dialog').count()); i++) {
    await page.keyboard.press('Escape')
    await page.clock.runFor(500)
  }
}
/** Opens the Grind sheet where there is one (tablet, phone); the computer shows the card. */
async function openGrind(page) {
  const tile = page.getByTestId('tile-grind')
  if ((await tile.isVisible()) && !(await page.getByRole('dialog').count())) await tile.click()
  await page.clock.runFor(500)
}
async function shows(page, n) {
  await openGrind(page)
  await expect(visible(page.getByText(new RegExp(`^${n} clicks`)))).toBeVisible()
}
async function useBagA(page) {
  await closeSheets(page)
  if (await page.getByTestId('tile-grind').isVisible()) await visible(page.getByRole('button', { name: /^Coffee / })).click()
  await visible(page.getByRole('button', { name: /My coffees/ })).click()
  const sheet = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /^My coffees$/ }) })
  await sheet.getByRole('button', { name: /^Bag A/ }).locator('xpath=..').getByRole('button', { name: /^Use$/ }).click()
  await page.clock.runFor(500)
  await closeSheets(page)
}
async function pickGrinder(page, from, name) {
  await openGrind(page)
  await visible(page.getByRole('button', { name: from })).click()
  const picker = page.getByRole('dialog', { name: 'Grinder' })
  await picker.getByRole('textbox').or(picker.getByRole('searchbox')).or(picker.getByRole('combobox')).first().fill(name)
  await page.clock.runFor(500)
  await picker.getByRole('button', { name: new RegExp(name) }).or(picker.getByRole('option', { name: new RegExp(name) })).first().click()
  await page.clock.runFor(500)
}

const bag = { roastStyle: 'medium', process: 'washed', flavors: [] }
const recipe = { id: 'u-m', name: 'Medium V60', method: 'v60', flavor: '', mechanic: '', origin: 'You', coffeeG: 15, ratioN: 16.7, wantedC: 93, timeS: 180, grind: 'medium', steps: [], createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }
const coffee = (id, name, grinderOffset) => ({ id, name, bag, createdAt: '2026-12-01T00:00:00Z', last: { method: 'v60', mineId: 'u-m', grinderId: 'comandante-c40', grinderOffset } })
const cup = { at: '2026-12-31T08:00:00Z', lot: 'coffee:a', method: 'v60', recipe: 'Medium V60', mineId: 'u-m', doseG: 15, waterG: 250, ratio: 16.7, grind: 'medium', grinderId: 'comandante-c40', setting: 23, modelAt: 22.9, settingLabel: '23 clicks', taste: { balance: 'balanced', strength: 'right' } }

for (const orientation of ['upright', 'sideways']) {
  test(`a coffee keeps its 1.9 offset after a brew on a second grinder, ${orientation}`, async ({ page }, info) => {
    test.setTimeout(90_000)
    test.skip(orientation === 'sideways' && info.project.name === 'desktop', 'a computer screen does not turn')
    if (orientation === 'sideways') {
      const { width, height } = page.viewportSize()
      await page.setViewportSize({ width: height, height: width })
    }
    await page.addInitScript((data) => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', '1')
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v)
    }, {
      'kaffe.mode': 'brew',
      'kaffe.welcomed': '1',
      'kaffe.locale': 'en',
      'kaffe.grinder': 'comandante-c40',
      'kaffe.grinderOffset.v1': '{}',
      'kaffe.brew.mine.v1': JSON.stringify([recipe]),
      'kaffe.coffees.v1': JSON.stringify([coffee('a', 'Bag A', 3), coffee('b', 'Bag B', 0)]),
      'kaffe.journal.v1': JSON.stringify([cup]),
    })
    await page.clock.install()
    await page.goto(base)
    await expect(start(page)).toBeVisible()
    await useBagA(page)
    await shows(page, 23)

    await pickGrinder(page, /^Comandante/, 'K6')
    await closeSheets(page)
    await start(page).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click()
    await page.clock.fastForward(300_000)
    await page.getByRole('dialog').getByRole('button', { name: /^★/ }).click()
    await page.clock.runFor(500)
    await closeSheets(page)
    const last = () => page.evaluate(() => JSON.parse(localStorage.getItem('kaffe.coffees.v1')).find((c) => c.id === 'a').last)
    expect(await last()).toMatchObject({ grinderId: 'kingrinder-k6', otherOffsets: { 'comandante-c40': 3 } })

    await pickGrinder(page, /^KINGrinder/, 'C40')
    await shows(page, 23)
    await page.screenshot({ path: path.resolve(__dirname, `../../qa-artifacts/grinder-two-mills-${info.project.name}-${orientation}.png`) })

    await page.reload()
    await expect(start(page)).toBeVisible()
    await useBagA(page)
    // The coffee was last brewed on the K6, so that grinder comes back with it.
    await pickGrinder(page, /^KINGrinder/, 'C40')
    await shows(page, 23)
  })
}
