/**
 * QA journeys: grinder settings (DISCOVERY "Grinder Settings", build t_fdc0e2b0, Kaffe 1.10.0).
 *
 * The files in fixtures/grinder-1.9.0/ are what the real Kaffe 1.9.0 stored and exported after offsets of +3, +1 and
 * -2 on three catalogue mills and one saved coffee each. `shown.json` is what 1.9.0 showed then. No personal data.
 *
 *   factory-e2e /home/daniel/dev/kaffe grinder-settings
 */
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { appURL } = require('./run-build.cjs')

const FIX = path.join(__dirname, 'fixtures/grinder-1.9.0')
const STORED = JSON.parse(fs.readFileSync(path.join(FIX, 'storage.json'), 'utf8'))
const BACKUP = fs.readFileSync(path.join(FIX, 'backup.json'), 'utf8')

let base
test.beforeAll(async () => {
  test.setTimeout(180_000)
  base = await appURL()
})

const visible = (l) => l.filter({ visible: true }).first()
const desk = (page) => (page.viewportSize()?.width ?? 0) >= 1024
const control = (page) => visible(page.getByTestId('grind-setting'))
const field = (page) => control(page).getByRole('spinbutton')
const shot = (page, name) => page.screenshot({ path: path.resolve(__dirname, `../../qa-artifacts/qa-grind-${name}-${test.info().project.name}.png`) })
const note = (text) => test.info().annotations.push({ type: 'measured', description: text })

async function seed(page, data = {}, locale = 'en') {
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v)
  }, { 'kaffe.mode': 'brew', 'kaffe.welcomed': '1', 'kaffe.locale': locale, ...data })
  await page.goto(base)
  await ready(page)
}
const ready = (page) => expect(visible(page.getByRole('button', { name: /Start|Empezar|Iniciar/ }))).toBeVisible()
async function reload(page) {
  await page.reload()
  await ready(page)
}
/** The Grind sheet on tablet and phone; the computer shows the card. */
async function openGrind(page) {
  if (!desk(page)) await page.getByTestId('tile-grind').click()
  await expect(control(page)).toBeVisible()
}
const closeSheets = async (page) => {
  if (!desk(page)) await page.keyboard.press('Escape')
}
async function type(page, text) {
  await field(page).fill(text)
  await field(page).press('Enter')
}
const esc = (s) => s.replace(/[.+]/g, '\\$&')
/** The big number on the card or sheet. */
const headline = (page, value, clicks) =>
  expect(visible(page.getByText(clicks ? new RegExp(`^${esc(value)} (clicks|clics)`) : value, { exact: !clicks }))).toBeVisible()

/** The same number on the card, on the tile, in the steps and in the timer. */
async function everywhere(page, value, { clicks, es = false }) {
  const inStep = clicks ? `(${value} ${es ? 'clics' : 'clicks'})` : `(${es ? 'posición' : 'setting'} ${value})`
  await openGrind(page)
  await expect(field(page)).toHaveValue(value)
  await headline(page, value, clicks)
  await closeSheets(page)
  if (desk(page)) await expect(visible(page.getByText(inStep))).toBeVisible()
  else await expect(page.getByTestId('tile-grind')).toContainText(value)
  await visible(page.getByRole('button', { name: /^(Start|Empezar|Iniciar)/ })).click()
  const timer = page.getByRole('dialog').filter({ has: page.getByRole('list', { name: /Brew steps|steps|Pasos/i }) })
  await expect(timer).toContainText(inStep)
  await shot(page, `timer-${value.replace(/[^0-9a-z]/gi, '_')}`)
  await reload(page)
}

async function pickMill(page, name) {
  await openGrind(page).catch(() => {})
  await visible(page.getByRole('button', { name: /^(Comandante|Baratza|Eureka|1Zpresso|Timemore|None)/ })).click()
  const picker = page.getByRole('dialog', { name: /^(Grinder|Molino)$/ })
  await picker.getByRole('textbox').fill(name)
  await picker.getByRole('button', { name: new RegExp(name.replace(/ /g, ' ?')) }).first().click()
  await expect(picker).toHaveCount(0)
}

/** Use the saved coffee of this name. */
async function useCoffee(page, name) {
  if (!desk(page)) await page.getByTestId('tile-coffee').click()
  await visible(page.getByRole('button', { name: /My coffees|Mis cafés/ })).click()
  const mine = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /^(My coffees|Mis cafés)$/ }) })
  // The row of this coffee: its name button and its own Use button.
  const row = mine.getByRole('button', { name: new RegExp(`^${name}`) }).locator('xpath=..')
  await row.getByRole('button', { name: /^(Use|Usar)$/ }).click()
  for (let i = 0; i < 3 && (await page.getByRole('dialog').count()); i++) await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

const shownNow = async (page) => {
  await openGrind(page)
  const v = await field(page).inputValue()
  await closeSheets(page)
  return v
}
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key)

for (const [kind, id, typed, clicks] of [
  ['click', 'comandante-c40', '28', true],
  ['dial', 'baratza-encore-esp', '27.5', false],
  ['rotation', 'eureka-mignon-specialita', '1+4', false],
  ['dotted', '1zpresso-j', '2.4.5', false],
]) {
  test(`${kind} mill: the typed number is on the card, in the steps and in the timer after a reload`, async ({ page }) => {
    await seed(page, { 'kaffe.grinder': id })
    await openGrind(page)
    const kaffe = await field(page).inputValue()
    expect(kaffe).not.toBe(typed)
    await type(page, typed)
    await expect(field(page)).toHaveValue(typed)
    await expect(control(page)).toContainText(`Kaffe suggests ${kaffe}.`)
    await reload(page)
    await everywhere(page, typed, { clicks })
    note(`${id}: Kaffe ${kaffe}, typed ${typed}, kept after reload on card, steps and timer`)
  })
}

test('past the chart the number is kept; down to the burr-safe minimum − stops there', async ({ page }) => {
  await seed(page, { 'kaffe.grinder': 'timemore-c3s-pro' })
  await openGrind(page)
  await type(page, '60')
  await expect(field(page)).toHaveValue('60')
  await expect(control(page)).toContainText(/Past the usual V60 range, \d+–\d+/)
  await control(page).getByRole('button', { name: 'One click coarser, to 61' }).click()
  await expect(field(page)).toHaveValue('61')
  await reload(page)
  await everywhere(page, '61', { clicks: true })
  await openGrind(page)
  await type(page, '8')
  const minus = control(page).getByRole('button', { name: /^One click finer/ })
  await minus.click()
  await minus.click()
  await expect(field(page)).toHaveValue('6')
  await expect(minus).toBeDisabled()
  await expect(control(page)).toContainText('6 is the finest safe setting: below it the burrs touch.')
  await type(page, '2')
  await expect(field(page)).toHaveValue('6')
  await shot(page, 'floor')
  await reload(page)
  await everywhere(page, '6', { clicks: true })
})

test('espresso shows its own number and the burr-safe stop; changing brewer moves the number and keeps the correction', async ({ page }) => {
  await seed(page, { 'kaffe.grinder': 'timemore-chestnut-x' })
  const brewer = async (name) => {
    if (desk(page)) await visible(page.getByRole('button', { name: /^All \d+/ })).click()
    else await page.getByTestId('tile-brewer').click()
    await visible(page.getByRole('dialog').getByRole('button', { name })).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  const read = async () => {
    await openGrind(page)
    const value = await field(page).inputValue()
    await closeSheets(page)
    return value
  }
  const v60 = await read()
  await openGrind(page)
  await control(page).getByRole('button', { name: /^One step coarser/ }).click()
  const v60Mine = await field(page).inputValue()
  await closeSheets(page)
  await brewer(/^Chemex/)
  const chemexMine = await read()
  await brewer(/^Espresso/)
  const espressoMine = await read()
  await openGrind(page)
  await shot(page, 'espresso')
  await type(page, '0')
  const floor = await field(page).inputValue()
  await expect(control(page)).toContainText(`${floor} is the finest safe setting`)
  await expect(control(page).getByRole('button', { name: /^One step finer/ })).toBeDisabled()
  await shot(page, 'espresso-floor')
  expect(Number(floor)).toBe(3)
  expect(Number(v60Mine) - Number(v60)).toBe(0.5)
  expect(new Set([v60Mine, chemexMine, espressoMine]).size).toBe(3)
  note(`Chestnut X: V60 ${v60} -> ${v60Mine}; Chemex ${chemexMine}; espresso ${espressoMine}; burr-safe ${floor}`)
})

test('three mills keep their own corrections through switching and a reload', async ({ page }) => {
  await seed(page, { 'kaffe.grinder': 'comandante-c40' })
  const mills = [['Comandante C40', '28'], ['Baratza Encore ESP', '22'], ['Mignon Specialit', '1+5']]
  const kaffe = {}
  for (const [name, mine] of mills) {
    await pickMill(page, name)
    kaffe[name] = await field(page).inputValue()
    await type(page, mine)
    await closeSheets(page)
    await closeSheets(page)
    await reload(page)
  }
  for (const [name, mine] of [...mills, mills[0]]) {
    await pickMill(page, name)
    await expect(field(page)).toHaveValue(mine)
    await reload(page)
  }
  // "Use" on one mill leaves the others alone.
  await openGrind(page)
  await control(page).getByRole('button', { name: `Use ${kaffe['Comandante C40']}` }).click()
  await closeSheets(page)
  await reload(page)
  await pickMill(page, 'Baratza Encore ESP')
  await expect(field(page)).toHaveValue('22')
  await reload(page)
  await pickMill(page, 'Comandante C40')
  await expect(field(page)).toHaveValue(kaffe['Comandante C40'])
})

const coffee = (id, name, last) => ({ id, name, bag: { roastStyle: 'medium', process: 'washed', flavors: [] }, createdAt: '2026-12-01T00:00:00Z', last })

test('a saved coffee with an old offset or 0 does not replace the setting of the mill', async ({ page }) => {
  const coffees = [
    coffee('c0', 'Zero bag', { method: 'v60', grinderId: 'comandante-c40', grinderOffset: 0 }),
    coffee('c1', 'Old bag', { method: 'v60', grinderId: 'comandante-c40', grinderOffset: -2 }),
    coffee('c2', 'Other mill bag', { method: 'v60', grinderId: 'baratza-encore-esp', grinderOffset: -2 }),
  ]
  await seed(page, { 'kaffe.grinder': 'comandante-c40', 'kaffe.coffees.v1': JSON.stringify(coffees) })
  await openGrind(page)
  await type(page, '29')
  await closeSheets(page)
  for (const name of ['Zero bag', 'Old bag']) {
    await useCoffee(page, name)
    expect(await shownNow(page), name).toBe('29')
    await reload(page)
    expect(await shownNow(page), `${name} after reload`).toBe('29')
  }
  // A mill with nothing of its own takes the coffee's old offset.
  await useCoffee(page, 'Other mill bag')
  await openGrind(page)
  const adopted = await field(page).inputValue()
  await expect(control(page)).toContainText(/Kaffe suggests/)
  expect(Number(adopted)).toBeLessThan(25.5)
  note(`C40 stayed 29 with coffees storing 0 and -2; Encore ESP, which had nothing, shows ${adopted} from the coffee's -2`)
  const kept = await stored(page, 'kaffe.coffees.v1')
  expect(kept.map((c) => c.last.grinderOffset)).toEqual([0, -2, -2])
})

for (const [balance, step, line] of [
  ['sour', -1, 'the last cup tasted sour'],
  ['bitter', 1, 'the last cup tasted bitter'],
]) {
  test(`correction plus a ${balance} cup; then "Brew this again"`, async ({ page }) => {
    const cup = { at: '2026-12-30T08:00:00Z', lot: 'coffee:c1', method: 'v60', recipe: 'V60', doseG: 15, waterG: 250, ratio: 16.7, grind: 'medium-coarse', setting: 28, modelAt: 28, grindModel: 2, grinderId: 'comandante-c40', taste: { balance, strength: 'right' } }
    // An older cup at another number, to brew again.
    const older = { ...cup, at: '2026-12-20T08:00:00Z', setting: 31, modelAt: 25, taste: { balance: 'balanced', strength: 'right' } }
    await seed(page, {
      'kaffe.grinder': 'comandante-c40',
      'kaffe.grinderCorrection.v2': JSON.stringify({ 'comandante-c40': { d: 3 } }),
      'kaffe.coffees.v1': JSON.stringify([coffee('c1', 'Example bag')]),
      'kaffe.journal.v1': JSON.stringify([cup, older]),
    })
    await useCoffee(page, 'Example bag')
    await openGrind(page)
    // Yours stays 28 (Kaffe 25 + 3); the cup's lesson moves the big number from it.
    await expect(field(page)).toHaveValue('28')
    const text = await control(page).innerText()
    const to = Number(text.match(/turn to (\d+): /)?.[1])
    expect(Math.sign(to - 28), text).toBe(step)
    await expect(control(page)).toContainText(line)
    await headline(page, String(to), true)
    await shot(page, `cup-${balance}`)
    await closeSheets(page)
    if (desk(page)) await expect(visible(page.getByText(`(${to} clicks)`))).toBeVisible()
    await visible(page.getByRole('button', { name: /^Start/ })).click()
    await expect(page.getByRole('dialog').last()).toContainText(`(${to} clicks)`)
    await reload(page)

    await useCoffee(page, 'Example bag')
    await openGrind(page)
    await visible(page.getByRole('button', { name: /All cups/ })).click()
    await visible(page.getByRole('button', { name: 'Brew this again' }).nth(0)).waitFor()
    await page.getByRole('button', { name: 'Brew this again' }).filter({ visible: true }).last().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await openGrind(page)
    await expect(field(page)).toHaveValue('28')
    await expect(control(page)).toContainText('For this brew, turn to 31: the setting you used then.')
    await headline(page, '31', true)
    await shot(page, `again-${balance}`)
    await closeSheets(page)
    await visible(page.getByRole('button', { name: /^Start/ })).click()
    await expect(page.getByRole('dialog').last()).toContainText('(31 clicks)')
    expect((await stored(page, 'kaffe.grinderCorrection.v2'))['comandante-c40'].d).toBe(3)
    note(`yours 28; after a ${balance} cup turn to ${to}; brew again 31; stored correction still +3`)
  })
}

// The written rule (docs/BREW.md, CHANGELOG): a correction saved up to 1.9 shows the same number on a medium V60.
// MEDIUM_190 is what 1.9.0's own code gives there (scripts/qa/grinder-figures.txt).
const MEDIUM_190 = { 'comandante-c40': '23', 'timemore-c2': '19', 'baratza-encore-esp': '19.5' }
// The default card is a medium-coarse V60. 1.9.0 showed 24, 20 and 21 there (shown.json); the C2 now reads one click
// more, which the rule allows ("on other brewers ... can differ a little").
const DEFAULT_NOW = { 'comandante-c40': '24', 'timemore-c2': '21', 'baratza-encore-esp': '21' }
const NAMES = { 'comandante-c40': 'Comandante C40', 'timemore-c2': 'Timemore Chestnut C2', 'baratza-encore-esp': 'Baratza Encore ESP' }

const MEDIUM = { id: 'u-qa', name: 'QA medium V60', method: 'v60', flavor: '', mechanic: '', origin: 'You', coffeeG: 15, ratioN: 16.7, wantedC: 93, timeS: 180, grind: 'medium', steps: [], createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' }

async function expect190(page, expected = DEFAULT_NOW) {
  for (const [bag, id] of [['Bag A', 'comandante-c40'], ['Bag B', 'timemore-c2'], ['Bag C', 'baratza-encore-esp']]) {
    await useCoffee(page, bag)
    expect(await shownNow(page), `${id} with ${bag}`).toBe(expected[id])
    await reload(page)
    // A reload drops the coffee's recipe and shows the default card again.
    expect(await shownNow(page), `${id} after reload`).toBe(DEFAULT_NOW[id])
  }
}

test('data saved by 1.9.0 (+3, +1, -2) keeps its numbers on a medium V60', async ({ page }) => {
  expect(JSON.parse(STORED['kaffe.grinderOffset.v1'])).toEqual({ 'comandante-c40': 3, 'timemore-c2': 1, 'baratza-encore-esp': -2 })
  await seed(page, STORED)
  expect(await shownNow(page)).toBe(DEFAULT_NOW[STORED['kaffe.grinder']])
  await expect190(page)
  // The same saved data on a medium V60: the numbers 1.9.0 gave.
  await page.evaluate((recipe) => {
    const coffees = JSON.parse(localStorage.getItem('kaffe.coffees.v1'))
    for (const c of coffees) c.last = { method: 'v60', mineId: recipe.id, grinderId: c.last.grinderId, grinderOffset: c.last.grinderOffset }
    localStorage.setItem('kaffe.coffees.v1', JSON.stringify(coffees))
    localStorage.setItem('kaffe.brew.mine.v1', JSON.stringify([recipe]))
  }, MEDIUM)
  await reload(page)
  await expect190(page, MEDIUM_190)
  expect(await stored(page, 'kaffe.grinderOffset.v1')).toEqual({ 'comandante-c40': 3, 'timemore-c2': 1, 'baratza-encore-esp': -2 })
  note('1.9.0 browser data. Medium V60: C40 23, C2 19, Encore ESP 19.5, as 1.9.0. Default medium-coarse card: 24, 21, 21 (1.9.0 showed 24, 20, 21)')
})

async function restore(page, how) {
  await visible(page.getByRole('button', { name: 'Menu', exact: true })).click()
  await page.getByRole('menuitem', { name: /Back up or restore/ }).click()
  const dialog = page.getByRole('dialog', { name: /Back up or restore/ })
  await dialog.locator('input[type=file]').setInputFiles({ name: 'kaffe-backup.json', mimeType: 'application/json', buffer: Buffer.from(BACKUP) })
  page.once('dialog', (d) => d.accept())
  await dialog.getByRole('button', { name: how, exact: true }).click()
  await dialog.getByRole('button', { name: /^Reload/ }).click()
  await ready(page)
}

for (const how of ['Replace everything', 'Merge']) {
  test(`${how} with a 1.9.0 backup file on an empty device brings the 1.9.0 offsets`, async ({ page }) => {
    await seed(page)
    await restore(page, how)
    await expect190(page)
  })

  test(`${how} with a 1.9.0 backup file keeps a setting made on this device`, async ({ page }) => {
    await seed(page, { 'kaffe.grinder': 'comandante-c40' })
    await openGrind(page)
    await type(page, '30')
    await closeSheets(page)
    await restore(page, how)
    await useCoffee(page, 'Bag A')
    expect(await shownNow(page)).toBe('30')
    await useCoffee(page, 'Bag B')
    expect(await shownNow(page)).toBe(DEFAULT_NOW['timemore-c2'])
  })
}

test('no grinder says to choose one, and "None" is remembered', async ({ page }) => {
  await seed(page, { 'kaffe.grinder': 'comandante-c40' })
  await openGrind(page)
  await visible(page.getByRole('button', { name: /^Comandante/ })).click()
  await page.getByRole('dialog', { name: 'Grinder' }).getByRole('button', { name: 'None' }).click()
  await reload(page)
  if (!desk(page)) await page.getByTestId('tile-grind').click()
  await expect(visible(page.getByText('Choose your grinder to get its number.'))).toBeVisible()
  await expect(page.getByTestId('grind-setting')).toHaveCount(0)
  await expect(page.getByText(/\(\d+ clicks\)/)).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('kaffe.grinder'))).toBeNull()
  await shot(page, 'none')
})

test('Spanish: click and dial numbers on the card, steps and timer', async ({ page }) => {
  await seed(page, { 'kaffe.grinder': 'comandante-c40' }, 'es')
  await openGrind(page)
  await expect(control(page)).toContainText('Tu ajuste')
  await type(page, '28')
  await expect(control(page)).toContainText('Kaffe sugiere 25.')
  await shot(page, 'es')
  await reload(page)
  await everywhere(page, '28', { clicks: true, es: true })
  await expect(page.getByText(/\d+ clicks/)).toHaveCount(0)
})

const EXAMPLES = [
  // mill, then the published V60 numbers of the evidence table that a medium V60 start must fall in.
  ['comandante-c40', 24, 27],
  ['timemore-c3s-pro', 13, 17],
  ['timemore-c2', 13, 16],
  ['1zpresso-zp6', 4.0, 5.0],
  ['1zpresso-zp6-special', 4.0, 5.0],
  ['kingrinder-k6', 80, 100],
  ['wacaco-exagrind', 29, 42],
  ['baratza-encore-esp', 23, 25],
  ['fellow-ode-brew-grinder-gen-2', 4, 5],
]

test('a medium V60 start is inside the published numbers, mill by mill', async ({ page }) => {
  test.setTimeout(180_000)
  await seed(page)
  const got = []
  for (const [id, lo, hi] of [...EXAMPLES, ['1zpresso-j', null, null]]) {
    await page.evaluate(([g, c]) => {
      localStorage.setItem('kaffe.grinder', g)
      localStorage.setItem('kaffe.coffees.v1', JSON.stringify([c]))
    }, [id, coffee('c1', 'Example bag', { method: 'v60', grinderId: id, mineId: 'u-qa' })])
    await page.evaluate((r) => localStorage.setItem('kaffe.brew.mine.v1', JSON.stringify([r])), MEDIUM)
    await reload(page)
    await useCoffee(page, 'Example bag')
    await openGrind(page)
    const value = await field(page).inputValue()
    got.push(`${id} ${value}`)
    if (lo == null) expect(value, id).toBe('2.0.9')
    else {
      expect.soft(Number(value), id).toBeGreaterThanOrEqual(lo)
      expect.soft(Number(value), id).toBeLessThanOrEqual(hi)
    }
  }
  note(got.join(', '))
})
