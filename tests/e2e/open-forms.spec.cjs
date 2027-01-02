// An open lot or recipe form keeps what another tab changed, on the real built app, upright and sideways.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const { appURL } = require('./run-build.cjs')

const SHOTS = path.join(path.resolve(__dirname, '../..'), 'qa-artifacts/open-forms')
let base

test.use({ actionTimeout: 10_000 })

test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true })
  test.setTimeout(180_000)
  base = await appURL()
})

const visible = (locator) => locator.filter({ visible: true }).first()
const named = (scope, name) => visible(scope.getByRole('button', { name, exact: true }).or(scope.getByRole('tab', { name, exact: true })).or(scope.getByRole('radio', { name, exact: true })))
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), key)
const write = (page, key, list) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(list)])

const lot = { id: 'Alpha', name: 'Alpha', originId: 'colombia', varietyId: 'castillo', process: 'washed', altitudeM: 1700, boughtG: 1000, leftG: 1000 }
const recipe = {
  id: 'Mine', name: 'Mine', method: 'v60', coffeeG: 15, ratioN: 16, wantedC: 96, timeS: 180, grind: 'medium',
  steps: [{ at: '0:00', title: 'Bloom', detail: 'Pour 45 g' }], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
}

async function tabs(context, mode, seed) {
  const first = await context.newPage()
  await first.goto(base)
  await first.evaluate(([s, m]) => {
    localStorage.setItem('kaffe.mode', m)
    localStorage.setItem('kaffe.locale', 'en')
    localStorage.setItem('kaffe.welcomed', '1')
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v))
  }, [seed, mode])
  await first.reload()
  const second = await context.newPage()
  await second.goto(base)
  return [first, second]
}

async function editLot(page) {
  await named(page, 'Library').click()
  const panel = page.locator('main') // phones have no library layer
  await visible(page.locator('button[aria-pressed]', { hasText: 'Green lots' })).click() // the tab, not the Plan card's link
  await named(panel, 'Edit').click()
  return panel
}

for (const orientation of ['upright', 'sideways']) {
  test.describe(orientation, () => {
    test.beforeEach(async ({ page }, info) => {
      const { width, height } = page.viewportSize()
      test.skip(orientation === 'sideways' && info.project.name === 'desktop', 'a computer screen does not turn')
      if (orientation === 'sideways') await page.setViewportSize({ width: height, height: width })
    })

    const context = async (browser, page) => browser.newContext({ viewport: page.viewportSize() })

    test('a renamed lot keeps the weight saved in the other tab', async ({ browser, page }, info) => {
      const ctx = await context(browser, page)
      const [first, second] = await tabs(ctx, 'roast', { 'kaffe.green.v1': [lot] })
      const mine = await editLot(first)
      const theirs = await editLot(second)
      await theirs.getByLabel('Weight left (g)').fill('900')
      await named(theirs, 'Save').click()
      await expect.poll(async () => (await stored(first, 'kaffe.green.v1'))[0].leftG).toBe(900)
      await mine.getByLabel('Lot name').fill('Renamed')
      await named(mine, 'Save').click()
      expect(await stored(first, 'kaffe.green.v1')).toMatchObject([{ name: 'Renamed', leftG: 900 }])
      await first.screenshot({ path: path.join(SHOTS, `lot-${info.project.name}-${orientation}.png`) })
      await ctx.close()
    })

    test('a renamed recipe keeps the dose saved in the other tab', async ({ browser, page }, info) => {
      const ctx = await context(browser, page)
      const [first, second] = await tabs(ctx, 'brew', { 'kaffe.brew.mine.v1': [recipe] })
      // A computer has the "N recipes" sheet; smaller screens list them as tabs.
      const pill = first.getByRole('button', { name: /^\d+ recipes/ })
      if (await pill.isVisible()) await pill.click()
      await visible(first.getByRole('tab', { name: /Mine/ }).or(first.getByRole('dialog').getByRole('button', { name: /Mine/ }))).click()
      await named(first, 'Edit').click()
      const sheet = first.getByRole('dialog').last()
      await write(second, 'kaffe.brew.mine.v1', [{ ...recipe, coffeeG: 20 }])
      await expect.poll(async () => (await stored(first, 'kaffe.brew.mine.v1'))[0].coffeeG).toBe(20)
      await sheet.getByLabel('Name', { exact: true }).fill('Renamed')
      await sheet.screenshot({ path: path.join(SHOTS, `recipe-${info.project.name}-${orientation}.png`) })
      await named(sheet, 'Save').click()
      expect(await stored(first, 'kaffe.brew.mine.v1')).toMatchObject([{ name: 'Renamed', coffeeG: 20 }])
      await ctx.close()
    })
  })
}
