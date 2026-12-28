// Merging keeps later edits (S5) and writes no preference (S6), on the real built app (card t_61d02667).
// Two browser contexts are the two devices; edits are made by tapping.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const { spawn, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const SHOTS = path.join(ROOT, 'qa-artifacts/merge-edits')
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
  fs.mkdirSync(SHOTS, { recursive: true })
  if (base) return
  test.setTimeout(180_000)
  execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore' })
  const port = await freePort()
  server = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
  base = `http://127.0.0.1:${port}`
  await expect.poll(() => fetch(base).then((r) => r.ok, () => false), { timeout: 30_000 }).toBe(true)
})
test.afterAll(() => server?.kill())

const visible = (locator) => locator.filter({ visible: true }).first()
const named = (page, name) => visible(page.getByRole('button', { name, exact: true }).or(page.getByRole('tab', { name, exact: true })))
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key)

async function device(browser, page, seed) {
  const context = await browser.newContext({ viewport: page.viewportSize(), acceptDownloads: true })
  const p = await context.newPage()
  await p.goto(base)
  await p.evaluate((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
  }, { 'kaffe.mode': 'roast', 'kaffe.locale': 'en', ...seed })
  await p.reload()
  return p
}

async function show(p, mode) {
  await p.evaluate((m) => localStorage.setItem('kaffe.mode', m), mode)
  await p.reload()
}

async function openLibrary(p) {
  await show(p, 'roast')
  await named(p, 'Library').click()
  await expect(visible(p.getByTestId('library-row'))).toBeVisible()
}

async function openBackup(p) {
  await visible(p.getByRole('button', { name: 'Menu', exact: true })).click()
  await p.getByRole('menuitem', { name: /Back up or restore/ }).click()
  return p.getByRole('dialog', { name: /Back up or restore/ })
}

async function send(p) {
  const dialog = await openBackup(p)
  const [download] = await Promise.all([p.waitForEvent('download'), dialog.getByRole('button', { name: /^Download (backup|file to send)/ }).click()])
  const text = fs.readFileSync(await download.path(), 'utf8')
  await dialog.getByRole('button', { name: 'Close' }).click()
  return text
}

async function merge(p, text) {
  const dialog = await openBackup(p)
  await dialog.locator('input[type=file]').setInputFiles({ name: 'kaffe-backup.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  await dialog.getByRole('button', { name: 'Merge', exact: true }).click()
  await dialog.getByRole('button', { name: /Reload/ }).click()
  await p.waitForLoadState('load')
}

async function myCoffees(p) {
  await show(p, 'brew')
  await visible(p.getByRole('button', { name: /^My coffees/ })).or(visible(p.getByTestId('tile-coffee'))).first().click()
  const mine = p.getByRole('dialog').filter({ has: p.getByRole('heading', { name: 'My coffees', exact: true }) })
  if (!(await mine.count())) await visible(p.getByRole('button', { name: /^My coffees/ })).click()
  await expect(mine).toBeVisible()
  return mine
}

// As 1.8.2 stored them: no edit time.
const SEED = {
  'kaffe.coffees.v1': JSON.stringify([{ id: 'c1', name: 'Shared bag', bag: { roastStyle: 'light', process: 'washed', flavors: [] }, createdAt: '2026-12-01T10:00:00Z' }]),
  'kaffe.library.v1': JSON.stringify([{ id: 'p1', name: 'OLD_PLAN', curveName: 'Old plan', favorite: false, createdAt: '2026-12-01T10:00:00Z', kproText: '', intent: {}, roasts: [{ id: 'r1', at: '2026-12-01T10:00:00Z' }] }]),
}

test('S5/S6: a rename and an archive on the other device arrive, and no setting changes', async ({ browser, page }, info) => {
  test.setTimeout(120_000)
  const a = await device(browser, page, SEED)
  const b = await device(browser, page, { 'kaffe.timer.sound': 'off' })
  await merge(b, await send(a))
  expect(await stored(b, 'kaffe.coffees.v1')).toHaveLength(1)

  await openLibrary(b)
  await visible(b.getByRole('button', { name: 'More actions' })).click()
  await named(b, 'Rename').click()
  await b.getByRole('textbox', { name: 'Rename profile' }).fill('New plan name')
  await named(b, 'Save').click()
  await expect(visible(b.getByText('New plan name'))).toBeVisible()

  const mine = await myCoffees(b)
  await mine.getByRole('button', { name: /Shared bag/ }).first().click()
  await mine.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(mine.getByRole('button', { name: /Archived \(1\)/ })).toBeVisible()
  await mine.getByRole('button', { name: 'Close' }).click()

  const file = await send(b)
  await merge(a, file)

  await openLibrary(a)
  await expect(visible(a.getByText('New plan name'))).toBeVisible()
  await a.screenshot({ path: path.join(SHOTS, `${info.project.name}-library.png`) })
  const coffees = await myCoffees(a)
  await expect(coffees.getByRole('button', { name: /Archived \(1\)/ })).toBeVisible()
  await a.screenshot({ path: path.join(SHOTS, `${info.project.name}-coffees.png`) })
  // The sender has the timer sound off; this device never chose, and still has not.
  expect(await b.evaluate(() => localStorage.getItem('kaffe.timer.sound'))).toBe('off')
  expect(await a.evaluate(() => localStorage.getItem('kaffe.timer.sound'))).toBeNull()

  const data = () => a.evaluate(() => [localStorage.getItem('kaffe.coffees.v1'), localStorage.getItem('kaffe.library.v1')])
  await show(a, 'roast')
  const once = await data()
  const again = await openBackup(a)
  await again.locator('input[type=file]').setInputFiles({ name: 'kaffe-backup.json', mimeType: 'application/json', buffer: Buffer.from(file) })
  await again.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(again.getByText('Already up to date')).toBeVisible()
  expect(await data()).toEqual(once)

  await a.context().close()
  await b.context().close()
})
