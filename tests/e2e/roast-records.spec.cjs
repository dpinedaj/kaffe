// Roast records: one journey per acceptance criterion (1-10), on the real built app.
// factory-e2e runs every test on desktop (1280), tablet (834) and phone (412).
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const fs = require('node:fs')
const path = require('node:path')

const { appURL } = require('./run-build.cjs')

const ROOT = path.resolve(__dirname, '../..')
const SHOTS = path.join(ROOT, 'qa-artifacts/roast-records')
const KLOG = path.join(ROOT, 'public/examples/example-align-a.klog')
let base

test.beforeAll(async () => {
  test.setTimeout(180_000)
  base = await appURL()
})

const EN = {
  locale: 'en', plan: 'Plan', live: 'Live', now: 'Roast this now', newRoast: 'New roast', save: 'Save to library',
  markCc: 'Mark colour change', done: 'Done', none: 'No profile (clock only)', noName: 'Roast', library: 'Library',
  fc: 'First crack', cc: 'Colour change', end: 'End', records: 'Roast records', roasts: '2 roasts',
  one: '1 roast', two: '2 roasts', pillOne: '1 in Library', pillTwo: '2 in Library', charge: 'Charge', liveDtr: 'DTR now', markedFc: 'First crack (your mark)', logFile: 'Imported log: ', logFc: 'First crack in the log',
  sumMark: 'First crack (your mark)', sumStop: 'Roast time', sumDtr: 'DTR at stop', sumCc: 'Colour change (your mark): ',
}
const ES = {
  locale: 'es', plan: 'Planear', live: 'En vivo', now: 'Tostar ahora', newRoast: 'Nuevo tueste',
  markCc: 'Marcar cambio de color', done: 'Listo', none: 'Sin perfil (solo reloj)', noName: 'Tueste', library: 'Biblioteca',
  fc: 'Primer crack', cc: 'Cambio de color', end: 'Final', records: 'Registros de tuestes', roasts: '2 tuestes',
  one: '1 tueste', two: '2 tuestes', pillOne: '1 en Biblioteca', pillTwo: '2 en Biblioteca', charge: 'Carga', liveDtr: 'DTR ahora', markedFc: 'Primer crack (tu marca)', logFile: 'Log importado: ', logFc: 'Primer crack en el log',
  sumMark: 'Primer crack (tu marca)', sumStop: 'Tiempo de tueste', sumDtr: 'DTR al detener', sumCc: 'Cambio de color (tu marca): ',
}

async function open(page, w = EN) {
  await page.addInitScript((l) => {
    localStorage.setItem('kaffe.mode', 'roast')
    localStorage.setItem('kaffe.locale', l)
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream
  }, w.locale)
  await page.goto(base)
  await expect(page.getByTestId('chart-stage')).toBeVisible()
}

const wide = (page) => page.viewportSize().width >= 1024
const visible = (locator) => locator.filter({ visible: true })
const button = (page, name) => visible(page.getByRole('button', { name, exact: true }))
const primary = (page) => visible(page.getByTestId('roast-primary'))
const tab = (page, name) => page.getByTestId('mode-bar').getByRole('tab', { name, exact: true })
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kaffe.library.v1') || '[]'))
const records = (items) => items.flatMap((i) => i.roasts ?? [])
// A closed Library stays in the page, so "open" is what it declares (aria-hidden="false"), not Playwright's "visible".
const panel = (page) =>
  page.locator(wide(page) ? '[data-testid="library-layer"] > [aria-hidden="false"]' : '[data-testid="library-sheet"][aria-hidden="false"]')
const rows = (page) => panel(page).getByTestId('library-row')
const shot = (page, info, name) => page.screenshot({ path: path.join(SHOTS, `${info.project.name}-${name}.png`), animations: 'disabled' })
const clock = (s) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}` // as the app writes times

async function openLibrary(page, w = EN) {
  if (!(await panel(page).count())) await tab(page, w.library).click()
  await expect(panel(page)).toBeVisible()
  const back = panel(page).getByTestId('library-detail').getByRole('button').first()
  if (await back.count()) await back.click() // it reopens on the entry last looked at
}

/** Below 1024 px the Library is a sheet over the mode tabs: close it first, as a user has to. */
async function goTo(page, name) {
  if (!wide(page) && (await panel(page).count())) {
    await panel(page).getByRole('button', { name: /^(Close|Cerrar)$/ }).click()
    await expect(panel(page)).toHaveCount(0)
  }
  await tab(page, name).click()
}

async function openDetail(page, name, w = EN) {
  await openLibrary(page, w)
  await rows(page).getByRole('button', { name: new RegExp(`: ${name}$`) }).click()
  const detail = visible(page.getByTestId('library-detail'))
  await expect(detail).toBeVisible()
  return detail
}

/** "Roast this now" (from Plan or a Library row); a finished roast still on screen asks for "New roast". */
async function roastNow(page, w = EN) {
  await button(page, w.now).first().click()
  await expect(tab(page, w.live)).toHaveAttribute('aria-selected', 'true')
  const again = button(page, w.newRoast)
  if (await again.count()) await again.first().click()
}

/** Start, Charge, optionally the two marks, then Done. More than a second passes between steps so every time differs. */
async function drive(page, { cc = true, fc = true, doubleDone = false, w = EN } = {}) {
  await primary(page).click() // Start
  await expect(primary(page)).toHaveText(w.charge) // a second tap in the same instant is not counted
  await primary(page).click() // Charge
  await page.waitForTimeout(1100)
  if (cc) await button(page, w.markCc).click()
  await page.waitForTimeout(1100)
  if (fc) await primary(page).click() // Mark first crack
  await page.waitForTimeout(1100)
  const done = fc ? primary(page) : button(page, w.done)
  if (doubleDone) await done.dblclick()
  else await done.click()
}

/** The value of one line of the finished screen. */
const summary = (page, label) =>
  visible(page.locator('dl > div').filter({ has: page.locator('dt').getByText(label, { exact: true }) })).locator('dd').innerText()

async function pickProfile(page, name) {
  await visible(page.getByTestId('profile-picker')).click()
  await page.getByTestId('profile-option').filter({ hasText: name }).first().click()
}

/** What the Live setup says the chosen profile expects: first crack, plan end, target DTR. */
const expected = (page) => visible(page.getByTestId('live-expected')).innerText()

async function coffeeSheet(page) {
  if (wide(page)) await visible(page.getByRole('button', { name: /^All details/ })).first().click()
  else await page.getByTestId('roast-tile-coffee').click()
  return page.getByRole('dialog').last()
}

async function backupDialog(page) {
  await button(page, 'Menu').first().click()
  await page.getByRole('menuitem', { name: /Back up or restore/ }).click()
  return page.getByRole('dialog', { name: 'Back up or restore' })
}

test('AC1: the finished roast is in the Library within 1 s, with the marks of the finished screen', async ({ page }, info) => {
  await open(page)
  await roastNow(page)
  await drive(page)
  const t0 = Date.now()
  await tab(page, EN.library).click()
  await expect(rows(page)).toHaveCount(1, { timeout: 1000 })
  const ms = Date.now() - t0

  await goTo(page, EN.live) // back to the finished screen
  await expect(panel(page)).toHaveCount(0)
  const fc = await summary(page, EN.sumMark)
  const end = await summary(page, EN.sumStop)
  const dtr = await summary(page, EN.sumDtr)
  const cc = (await visible(page.getByText(EN.sumCc)).first().innerText()).replace(EN.sumCc, '').trim()
  for (const v of [fc, cc, end]) expect(v).toMatch(/^0:0[1-9]$/)
  expect(dtr).toMatch(/^\d+\.\d%$/)
  await shot(page, info, 'ac1-finished')

  const [item] = await stored(page)
  const when = await page.evaluate((at) => new Date(at).toLocaleString('en'), item.roasts[0].at)
  const detail = await openDetail(page, item.curveName)
  for (const text of [when, `${EN.fc} ${fc}`, `${EN.cc} ${cc}`, `${EN.end} ${end}`, dtr]) await expect(detail).toContainText(text)
  await detail.getByText(EN.records).scrollIntoViewIfNeeded()
  await shot(page, info, 'ac1-library')
  info.annotations.push({ type: 'observed', description: `row after ${ms} ms; ${when}; FC ${fc}, CC ${cc}, end ${end}, DTR ${dtr}` })
})

test('AC2: a finished roast survives a reload', async ({ page }, info) => {
  await open(page)
  await roastNow(page)
  await drive(page)
  const before = await stored(page)
  expect(records(before)).toHaveLength(1)
  await page.reload()
  expect(await stored(page)).toEqual(before)
  const detail = await openDetail(page, before[0].curveName)
  await expect(detail).toContainText(`${EN.fc} ${clock(before[0].roasts[0].fcS)}`)
  await expect(detail).toContainText(`${EN.end} ${clock(before[0].roasts[0].endS)}`)
  await shot(page, info, 'ac2-after-reload')
})

test('AC3: the entry keeps the planned curve and its bean, and takes a new name and a note', async ({ page }, info) => {
  await open(page)
  let sheet = await coffeeSheet(page)
  await sheet.getByRole('combobox', { name: 'Origin' }).selectOption('kenya')
  await sheet.getByRole('combobox', { name: 'Process' }).selectOption('natural')
  await page.keyboard.press('Escape')
  await roastNow(page)
  const planned = await expected(page)
  await drive(page)
  const [item] = await stored(page)
  expect(item.intent).toMatchObject({ originId: 'kenya', process: 'natural' })
  expect(item.kproText).toContain('roast_profile:')

  await openLibrary(page)
  await rows(page).getByRole('button', { name: 'More actions' }).click()
  await rows(page).getByRole('button', { name: 'Rename', exact: true }).click()
  await rows(page).getByRole('textbox', { name: 'Rename profile' }).fill('QA Nyeri')
  await rows(page).getByRole('button', { name: 'Save', exact: true }).click()
  let detail = await openDetail(page, 'QA Nyeri')
  await detail.getByRole('button', { name: '+ Notes' }).click()
  await detail.getByPlaceholder(/Cup, crack/).fill('QA: juicy, drop earlier')
  await detail.getByPlaceholder(/Cup, crack/).blur()

  await page.reload()
  detail = await openDetail(page, 'QA Nyeri')
  await expect(detail).toContainText('QA: juicy, drop earlier')
  await shot(page, info, 'ac3-detail')
  const [kept] = await stored(page)
  expect(kept.kproText).toBe(item.kproText)

  // Change the bean in Plan, then open the entry: its own bean and curve come back.
  await goTo(page, EN.plan)
  sheet = await coffeeSheet(page)
  await sheet.getByRole('combobox', { name: 'Origin' }).selectOption('ethiopia')
  await page.keyboard.press('Escape')
  await openLibrary(page)
  await rows(page).getByRole('button', { name: 'Open', exact: true }).click()
  sheet = await coffeeSheet(page)
  await expect(sheet.getByRole('combobox', { name: 'Origin' })).toHaveValue('kenya')
  await expect(sheet.getByRole('combobox', { name: 'Process' })).toHaveValue('natural')
  await page.keyboard.press('Escape')
  await goTo(page, EN.live)
  const again = button(page, EN.newRoast)
  if (await again.count()) await again.first().click()
  await pickProfile(page, 'QA Nyeri')
  expect(await expected(page)).toBe(planned)
})

test('AC4: a saved plan stays one entry, roasted from Plan and from the Library, also after "Save to library"', async ({ page }, info) => {
  await open(page)
  await button(page, EN.save).first().click()
  await expect.poll(async () => (await stored(page)).length).toBe(1)
  const [saved] = await stored(page)
  await page.waitForTimeout(1100)
  await page.reload() // the plan is generated again, at a later second
  await tab(page, EN.plan).click()
  await roastNow(page)
  await drive(page)
  let items = await stored(page)
  expect(items.map((i) => i.id)).toEqual([saved.id])
  expect(records(items)).toHaveLength(1)

  await openLibrary(page)
  await roastNow(page) // the Library row's own button
  await drive(page)
  items = await stored(page)
  expect(items.map((i) => i.id)).toEqual([saved.id])
  expect(records(items)).toHaveLength(2)

  await goTo(page, EN.plan)
  await button(page, EN.save).first().click() // a later "Save to library"
  await page.reload()
  items = await stored(page)
  expect(records(items)).toHaveLength(2)
  expect(items.find((i) => i.id === saved.id).roasts).toHaveLength(2)
  await openLibrary(page)
  await expect(rows(page).filter({ hasText: EN.roasts })).toHaveCount(1)
  await shot(page, info, 'ac4-library')
  info.annotations.push({ type: 'observed', description: `entries after the later Save to library: ${items.length}; roasts per entry: ${items.map((i) => i.roasts?.length ?? 0)}` })
})

test('AC4: "Save to library" after roasting an unsaved plan keeps one entry, and the next roast joins it', async ({ page }, info) => {
  await open(page)
  await roastNow(page)
  await drive(page)
  await goTo(page, EN.plan)
  await button(page, EN.save).first().click()
  await openLibrary(page)
  await expect(rows(page).first()).toBeVisible() // or the picture is taken before the list draws
  await shot(page, info, 'ac4-save-after-roast')
  expect((await stored(page)).map((i) => i.roasts?.length ?? 0), 'roasts per entry after Save').toEqual([1])
  await goTo(page, EN.plan)
  await roastNow(page)
  await drive(page)
  expect((await stored(page)).map((i) => i.roasts?.length ?? 0), 'roasts per entry after the second roast').toEqual([2])
})

test('AC5: one unsaved plan roasted twice, more than a second apart, is one entry with two roasts', async ({ page }, info) => {
  await open(page)
  await roastNow(page)
  await drive(page)
  await page.waitForTimeout(1100)
  await page.reload()
  await tab(page, EN.plan).click()
  await roastNow(page)
  await drive(page, { doubleDone: true }) // a double tap on Done must not file the roast twice
  const items = await stored(page)
  expect(items).toHaveLength(1)
  expect(items[0].roasts).toHaveLength(2)
  expect(new Set(items[0].roasts.map((r) => r.id)).size).toBe(2)
  await openLibrary(page)
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText(EN.roasts)
  await shot(page, info, 'ac5-library')
})

for (const afterPlan of [false, true]) {
  test(`AC6: ${afterPlan ? '"No profile" picked after a plan' : 'no profile and no plan'} gives a dated entry with marks and no curve`, async ({ page }, info) => {
    await open(page)
    if (afterPlan) {
      await roastNow(page)
      await pickProfile(page, EN.none)
    } else await tab(page, EN.live).click()
    await drive(page)
    const items = await stored(page)
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ kproText: '', curveName: EN.noName })
    const [r] = items[0].roasts
    expect(r.ccS).toBeGreaterThan(0)
    expect(r.fcS).toBeGreaterThan(r.ccS)
    expect(r.endS).toBeGreaterThan(r.fcS)
    await openLibrary(page)
    await expect(rows(page).getByRole('button', { name: EN.now })).toHaveCount(0)
    const detail = await openDetail(page, EN.noName)
    const when = await page.evaluate((at) => new Date(at).toLocaleString('en'), r.at)
    for (const text of [when, `${EN.fc} ${clock(r.fcS)}`, `${EN.cc} ${clock(r.ccS)}`, `${EN.end} ${clock(r.endS)}`]) await expect(detail).toContainText(text)
    await shot(page, info, `ac6-${afterPlan ? 'after-plan' : 'fresh'}`)
  })
}

test('AC7: without first crack, first crack and DTR stay empty, not zero', async ({ page }, info) => {
  await open(page)
  await roastNow(page)
  await drive(page, { fc: false })
  expect(await summary(page, EN.sumMark)).toBe('—')
  expect(await summary(page, EN.sumDtr)).toBe('—')
  await shot(page, info, 'ac7-finished')
  const [item] = await stored(page)
  expect(item.roasts[0]).not.toHaveProperty('fcS')
  expect(item.roasts[0]).not.toHaveProperty('dtr')
  const detail = await openDetail(page, item.curveName)
  await expect(detail).toContainText(`${EN.end} ${clock(item.roasts[0].endS)}`)
  await expect(detail).not.toContainText(EN.fc)
  await expect(detail).not.toContainText(/DTR|0:00|\b0(\.0)?%/)
  await detail.getByText(EN.records).scrollIntoViewIfNeeded()
  await shot(page, info, 'ac7-library')
})

test('AC8: a bad log is refused; importing a .klog adds its name and first crack to the same roast', async ({ page }, info) => {
  await open(page)
  await roastNow(page)
  await drive(page, { fc: false })
  const before = await stored(page)
  const input = page.locator('input[type="file"][accept=".klog"]')

  await input.setInputFiles({ name: 'broken.klog', mimeType: 'text/plain', buffer: Buffer.from('not a roast log') })
  await expect(visible(page.getByText('Could not read that log.'))).toBeVisible()
  expect(await stored(page)).toEqual(before)

  await input.setInputFiles(KLOG)
  await expect(visible(page.getByText(/example-align-a\.klog ·/))).toBeVisible()
  await shot(page, info, 'ac8-imported')
  await page.reload()
  const items = await stored(page)
  expect(items).toHaveLength(1)
  expect(items[0].roasts).toEqual([{ ...before[0].roasts[0], logName: 'example-align-a.klog', logFcS: 240 }])
  const detail = await openDetail(page, items[0].curveName)
  const record = detail.getByTestId('roast-record')
  await expect(record).toContainText(`${EN.logFile}example-align-a.klog`)
  await expect(record).toContainText(`${EN.logFc} 4:00`)
  await expect(record).not.toContainText(EN.fc + ' (your mark)') // no mark was made, so none is shown
  await record.scrollIntoViewIfNeeded()
  await shot(page, info, 'ac8-library')
  info.annotations.push({ type: 'observed', description: await record.innerText() })
})

test('AC9: the backup holds the roasts and restoring it in an empty browser brings them back', async ({ page, browser }, info) => {
  await open(page)
  await roastNow(page)
  await drive(page)
  await tab(page, EN.live).click()
  const original = await stored(page)
  expect(records(original)).toHaveLength(1)
  let dialog = await backupDialog(page)
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /^Download (backup|file to send)/ }).click()])
  const file = path.join(SHOTS, `${info.project.name}-backup.json`)
  await download.saveAs(file)
  expect(fs.readFileSync(file, 'utf8')).toContain(original[0].roasts[0].id)

  const { viewport, userAgent, hasTouch, isMobile, deviceScaleFactor } = info.project.use
  const context = await browser.newContext({ viewport, userAgent, hasTouch, isMobile, deviceScaleFactor })
  const empty = await context.newPage()
  await open(empty)
  expect(await stored(empty)).toEqual([])
  dialog = await backupDialog(empty)
  const input = dialog.locator('input[type="file"]')
  await input.setInputFiles({ name: 'wrong.json', mimeType: 'application/json', buffer: Buffer.from('not json') })
  await expect(dialog.getByRole('alert')).toContainText('damaged or is not from Kaffe')
  expect(await stored(empty)).toEqual([])
  await input.setInputFiles(file)
  await dialog.getByRole('button', { name: 'Merge', exact: true }).click()
  await dialog.getByRole('button', { name: 'Reload to see it', exact: true }).click()
  await expect(empty.getByTestId('chart-stage')).toBeVisible()
  expect(await stored(empty)).toEqual(original)
  const detail = await openDetail(empty, original[0].curveName)
  await expect(detail).toContainText(`${EN.fc} ${clock(original[0].roasts[0].fcS)}`)
  await shot(empty, info, 'ac9-restored')
  await context.close()
})

test('AC10: the same journey in Spanish has Spanish labels and names', async ({ page }, info) => {
  await open(page, ES)
  await tab(page, ES.live).click()
  await drive(page, { w: ES })
  for (const label of [ES.sumMark, ES.sumStop, ES.sumDtr]) await expect(visible(page.locator('dt').getByText(label, { exact: true }))).toBeVisible()
  await shot(page, info, 'ac10-finished')
  await openLibrary(page, ES)
  await expect(rows(page)).toContainText(ES.noName)
  const detail = await openDetail(page, ES.noName, ES)
  const [item] = await stored(page)
  const r = item.roasts[0]
  for (const text of [ES.records, 'Tostado', `${ES.fc} ${clock(r.fcS)}`, `${ES.cc} ${clock(r.ccS)}`, `${ES.end} ${clock(r.endS)}`, `${ES.sumDtr} ${(r.dtr * 100).toFixed(1)}%`]) await expect(detail).toContainText(text)
  await expect(detail).not.toContainText(/Roast records|Roasted|First crack|Colour change|\bEnd\b|DTR now/)
  await detail.getByText(ES.records).scrollIntoViewIfNeeded()
  await shot(page, info, 'ac10-library')
})

/* ---------- Library wording: W1 singular count, W2 DTR label, W3 imported log ---------- */

/** The count at the end of a row's second line, whole: "1 roasts" does not match "1 roast". */
const countIn = (row, text) => row.getByText(new RegExp(`· ${text}$`))
const pill = (page, name) => page.getByTestId('roast-banner').getByRole('button', { name, exact: true })

for (const w of [EN, ES]) {
  test(`W1 ${w.locale}: one roast reads "${w.one}", two read "${w.two}", in the Library row; the desktop banner counts Library entries`, async ({ page }, info) => {
    await open(page, w)
    await roastNow(page, w)
    await drive(page, { w })
    const [first] = await stored(page)
    await openLibrary(page, w)
    await expect(countIn(rows(page), w.one)).toBeVisible()
    await shot(page, info, `w1-${w.locale}-one-row`)
    if (wide(page)) {
      await goTo(page, w.plan)
      await expect(pill(page, w.pillOne)).toBeVisible()
      await shot(page, info, `w1-${w.locale}-one-pill`)
    }

    // The same plan again: its row counts two roasts. The pill counts Library entries, so it still says one.
    await goTo(page, w.plan)
    await roastNow(page, w)
    await drive(page, { w })
    await openLibrary(page, w)
    await expect(countIn(rows(page), w.two)).toBeVisible()
    await shot(page, info, `w1-${w.locale}-two-row`)
    if (wide(page)) {
      await goTo(page, w.plan)
      await expect(pill(page, w.pillOne)).toBeVisible()
    }

    // A second entry (a roast with no profile): the pill says two.
    await goTo(page, w.live)
    await button(page, w.newRoast).first().click()
    await pickProfile(page, w.none)
    await drive(page, { w })
    expect(await stored(page)).toHaveLength(2)
    await openLibrary(page, w)
    await expect(countIn(rows(page).filter({ hasText: first.curveName }), w.two)).toBeVisible()
    await expect(countIn(rows(page), w.one)).toHaveCount(1)
    if (wide(page)) {
      await goTo(page, w.plan)
      await expect(pill(page, w.pillTwo)).toBeVisible()
      await shot(page, info, `w1-${w.locale}-two-pill`)
    }
  })

  test(`W2 ${w.locale}: "${w.liveDtr}" while the roast runs, "${w.sumDtr}" on the finished screen and in the Library`, async ({ page }, info) => {
    await open(page, w)
    await roastNow(page, w)
    await primary(page).click() // Start
    await primary(page).click() // Charge
    await page.waitForTimeout(1100)
    await primary(page).click() // Mark first crack
    await page.waitForTimeout(1100)
    await expect(visible(page.getByText(w.liveDtr)).first()).toBeVisible()
    await expect(visible(page.getByText(w.sumDtr))).toHaveCount(0)
    await shot(page, info, `w2-${w.locale}-during`)
    await primary(page).click() // Done
    await expect(visible(page.locator('dt').getByText(w.sumDtr, { exact: true }))).toBeVisible()
    await expect(visible(page.getByText(w.liveDtr))).toHaveCount(0)
    const finished = await summary(page, w.sumDtr)
    await shot(page, info, `w2-${w.locale}-finished`)
    const [item] = await stored(page)
    const record = (await openDetail(page, item.curveName, w)).getByTestId('roast-record')
    await expect(record).toContainText(`${w.sumDtr} ${finished}`)
    await expect(record).not.toContainText(w.liveDtr)
    await record.scrollIntoViewIfNeeded()
    await shot(page, info, `w2-${w.locale}-library`)
  })

  test(`W3 ${w.locale}: after a reload the record shows the long log name and both first cracks; a record without a log is unchanged`, async ({ page }, info) => {
    await open(page, w)
    await roastNow(page, w)
    await drive(page, { w }) // the older roast: no log
    await button(page, w.newRoast).first().click()
    await drive(page, { w })
    const name = `qa-roast-${'x'.repeat(150)}.klog` // nothing to break the line on
    await page.locator('input[type="file"][accept=".klog"]').setInputFiles({ name, mimeType: 'text/plain', buffer: fs.readFileSync(KLOG) })
    await expect.poll(async () => (await stored(page))[0].roasts.filter((r) => r.logName === name).length).toBe(1)
    await page.reload()
    const [item] = await stored(page)
    const [older, newer] = item.roasts
    const detail = await openDetail(page, item.curveName, w)
    const records = detail.getByTestId('roast-record') // newest first
    await expect(records).toHaveCount(2)
    await expect(records.nth(0)).toContainText(`${w.markedFc} ${clock(newer.fcS)}`)
    await expect(records.nth(0)).toContainText(`${w.logFile}${name}`)
    await expect(records.nth(0)).toContainText(`${w.logFc} 4:00`)
    await expect(records.nth(1)).toContainText(`${w.fc} ${clock(older.fcS)}`)
    await expect(records.nth(1)).not.toContainText(/klog|\(/)
    await expect(records.nth(1)).not.toContainText(w.logFc)

    const text = records.nth(0).getByText(name)
    await text.scrollIntoViewIfNeeded()
    const size = await text.evaluate((el) => {
      const record = el.closest('[data-testid="roast-record"]')
      const over = []
      for (let n = el; n; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 1 && n.clientWidth) over.push(n.tagName + '.' + n.className)
      return { past: el.getBoundingClientRect().right - record.getBoundingClientRect().right, edge: el.getBoundingClientRect().right - innerWidth, page: document.documentElement.scrollWidth - innerWidth, over }
    })
    await shot(page, info, `w3-${w.locale}-library`)
    info.annotations.push({ type: 'observed', description: `${await records.nth(0).innerText()} || ${await records.nth(1).innerText()} || ${JSON.stringify(size)}` })
    expect(size.past).toBeLessThanOrEqual(1)
    expect(size.edge).toBeLessThanOrEqual(0)
    expect(size.page).toBeLessThanOrEqual(0)
    expect(size.over).toEqual([])
  })
}
