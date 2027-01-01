/**
 * A grinder correction in the mill's own notches (t_5204396e): a 1.9.0 offset keeps its number, one press is one
 * click, and reload and a saved coffee leave it alone. Example grinder from the public catalogue.
 *
 *   factory-e2e /home/daniel/dev/kaffe grinder-correction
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

/** Opens the Grind sheet where there is one (tablet, phone); the computer shows the card. */
async function grindCard(page) {
  const tile = page.getByTestId('tile-grind')
  await expect(page.getByRole('button', { name: /Start/ }).filter({ visible: true }).first()).toBeVisible()
  if (await tile.isVisible()) await tile.click()
}
const plus = (page) => visible(page.getByRole('button', { name: /^One click coarser/ }))
const shows = (page, n) => expect(visible(page.getByText(new RegExp(`^${n} clicks`)))).toBeVisible()

test('a 1.9.0 offset keeps its number, then moves one click and stays', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('kaffe.mode', 'brew')
    localStorage.setItem('kaffe.welcomed', '1')
    localStorage.setItem('kaffe.locale', 'en')
    localStorage.setItem('kaffe.grinder', 'comandante-c40')
    localStorage.setItem('kaffe.grinderOffset.v1', '{"comandante-c40":3}')
    localStorage.setItem('kaffe.coffees.v1', JSON.stringify([{ id: 'c1', name: 'Example bag', bag: { roastStyle: 'medium', process: 'washed', flavors: [] }, createdAt: '2026-12-01T00:00:00Z', last: { method: 'v60', grinderId: 'comandante-c40', grinderOffset: 0 } }]))
  })
  await page.goto(base)
  await grindCard(page)
  // The default card is a medium-coarse V60: 1.9.0 showed 24 clicks for +3.
  await shows(page, 24)
  await plus(page).click()
  await shows(page, 25)
  await page.screenshot({ path: path.resolve(__dirname, `../../qa-artifacts/grinder-correction-${test.info().project.name}.png`) })

  await page.reload()
  await grindCard(page)
  await shows(page, 25)

  // Tablet and phone turned sideways.
  if (test.info().project.name !== 'desktop') {
    const upright = page.viewportSize()
    await page.setViewportSize({ width: upright.height, height: upright.width })
    await page.reload()
    await grindCard(page)
    await shows(page, 25)
    await page.setViewportSize(upright)
    await page.reload()
    await grindCard(page)
  }

  // A saved coffee that carries an old offset of 0 does not erase it.
  await page.keyboard.press('Escape')
  if (await page.getByTestId('tile-grind').isVisible()) await visible(page.getByRole('button', { name: /^Coffee / })).click()
  await visible(page.getByRole('button', { name: /My coffees/ })).click()
  await visible(page.getByRole('button', { name: 'Use', exact: true })).click()
  await page.reload()
  await grindCard(page)
  await shows(page, 25)
})
