// Send to another device (card t_1f019bfb), on the real built app. Two browser contexts are the two devices.
// navigator.share is stubbed (the share menu belongs to the system): the very file the app hands it is merged.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const { spawn, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const SHOTS = path.join(ROOT, 'qa-artifacts/send-device')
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

const LISTS = {
  'kaffe.coffees.v1': ['id'],
  'kaffe.journal.v1': ['lot', 'at', 'method'],
  'kaffe.taste.v1': ['lot', 'at', 'method'],
  'kaffe.brew.mine.v1': ['id'],
  'kaffe.extract.v1': ['at', 'method'],
  'kaffe.library.v1': ['id'],
  'kaffe.green.v1': ['id'],
  'kaffe.cupping.v1': ['id'],
  'kaffe.listenSessions': ['id'],
}

/** One item of every kind, different on each device. */
function seed(d, day) {
  const at = `2026-12-0${day}T10:00:00.000Z`
  const items = {
    'kaffe.coffees.v1': { id: `c-${d}`, name: `Coffee ${d}`, bag: { roastStyle: 'light', process: 'washed', flavors: [] }, createdAt: at },
    'kaffe.journal.v1': { at, lot: `coffee:c-${d}`, method: 'v60', recipe: `Brew ${d}`, doseG: 15, waterG: 250, ratio: 16.7, grind: 'medium' },
    'kaffe.taste.v1': { at, lot: `coffee:c-${d}`, method: 'v60', balance: 'balanced', strength: 'right' },
    'kaffe.brew.mine.v1': { id: `u-${d}`, name: `Recipe ${d}`, method: 'v60', flavor: '', mechanic: '', origin: 'You', coffeeG: 15, ratioN: 16, wantedC: 94, timeS: 180, grind: 'medium', steps: [], createdAt: at, updatedAt: at },
    'kaffe.extract.v1': { at, method: 'v60', tds: 1.35, ey: 20 },
    'kaffe.library.v1': { id: `p-${d}`, name: `PLAN_${d}`, curveName: `Plan ${d}`, favorite: false, createdAt: at, kproText: '', intent: {}, roasts: [{ id: `r-${d}`, at }] },
    'kaffe.green.v1': { id: `g-${d}`, name: `Lot ${d}`, originId: '', varietyId: '', process: 'washed', leftG: 500 },
    'kaffe.cupping.v1': { id: `k-${d}`, roastId: `p-${d}`, cuppedOn: at.slice(0, 10), kind: 'affective', ratings: { flavor: 6 } },
    'kaffe.listenSessions': { id: `s-${d}`, startedAt: at, alerts: [], marks: [], trace: [] },
  }
  return Object.fromEntries(Object.entries(items).map(([k, v]) => [k, JSON.stringify([v])]))
}

async function device(browser, page, { storage = {}, share = true, locale = 'en', theme, errors = [] } = {}) {
  const context = await browser.newContext({ viewport: page.viewportSize(), acceptDownloads: true })
  await context.addInitScript((canShare) => {
    window.__share = { mode: 'ok', files: [], calls: 0 }
    navigator.canShare = (data) => canShare && !!data?.files?.length
    navigator.share = async ({ files }) => {
      window.__share.calls++
      if (window.__share.mode === 'closed') throw new DOMException('closed', 'AbortError')
      if (window.__share.mode === 'failed') throw new DOMException('no', 'NotAllowedError')
      window.__share.files.push({ name: files[0].name, type: files[0].type, text: await files[0].text() })
    }
  }, share)
  const p = await context.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(base)
  await p.evaluate((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
  }, { 'kaffe.mode': 'brew', 'kaffe.locale': locale, 'kaffe.brewStyle': 'tuned', ...(theme ? { 'kaffe.theme': theme } : {}), ...storage })
  await p.reload()
  return p
}

async function show(p, mode) {
  await p.evaluate((m) => localStorage.setItem('kaffe.mode', m), mode)
  await p.reload()
}

async function openBackup(p, menu = 'Menu', title = /Back up or restore/) {
  await visible(p.getByRole('button', { name: menu, exact: true })).click()
  await p.getByRole('menuitem', { name: title }).click()
  return p.getByRole('dialog', { name: title })
}
const close = (dialog, name = 'Close') => dialog.getByRole('button', { name, exact: true }).click()
const pick = (dialog, name, text) => dialog.locator('input[type=file]').setInputFiles({ name, mimeType: name.endsWith('.txt') ? 'text/plain' : 'application/json', buffer: Buffer.from(text) })

/** Send through the share menu and return the file it was handed. */
async function send(p) {
  const dialog = await openBackup(p)
  await dialog.getByRole('button', { name: /^Send to another device/ }).click()
  await expect(dialog.getByText('File shared')).toBeVisible()
  const file = await p.evaluate(() => window.__share.files.at(-1))
  await close(dialog)
  return file
}

async function merge(p, file, shot) {
  const dialog = await openBackup(p)
  await pick(dialog, file.name, file.text)
  await dialog.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Merged')
  if (shot) await p.screenshot({ path: shot })
  await dialog.getByRole('button', { name: 'Reload to see it' }).click()
  await p.waitForLoadState('load')
}

const putChat = (p, id) =>
  p.evaluate(
    (chatId) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('kaffe')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const tx = req.result.transaction('coachChats', 'readwrite')
          tx.objectStore('coachChats').put({ id: chatId, area: 'brew', title: chatId, createdAt: 1, updatedAt: 2, attachments: [], messages: [{ role: 'user', content: 'hi', at: 1 }] })
          tx.oncomplete = () => (req.result.close(), resolve())
        }
      }),
    id,
  )

/** Every kind of item, in an order both devices share. */
const everything = (p) =>
  p.evaluate(async (lists) => {
    const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v)
    const out = {}
    for (const [key, ids] of Object.entries(lists)) {
      const id = (x) => ids.map((f) => x[f]).join('|')
      out[key] = sorted(JSON.parse(localStorage.getItem(key) || '[]')).sort((a, b) => id(a).localeCompare(id(b)))
    }
    out.chats = await new Promise((resolve) => {
      const req = indexedDB.open('kaffe')
      req.onsuccess = () => {
        const all = req.result.transaction('coachChats').objectStore('coachChats').getAll()
        all.onsuccess = () => (req.result.close(), resolve(sorted(all.result).sort((a, b) => a.id.localeCompare(b.id))))
      }
    })
    return out
  }, LISTS)

async function myCoffees(p) {
  await show(p, 'brew')
  await visible(p.getByRole('button', { name: /^My coffees/ })).or(visible(p.getByTestId('tile-coffee'))).first().click()
  const mine = p.getByRole('dialog').filter({ has: p.getByRole('heading', { name: 'My coffees', exact: true }) })
  if (!(await mine.count())) await visible(p.getByRole('button', { name: /^My coffees/ })).click()
  await expect(mine).toBeVisible()
  return mine
}

async function openLibrary(p) {
  await show(p, 'roast')
  await named(p, 'Library').click()
  await expect(p.getByTestId('library-row').filter({ visible: true }).first()).toBeVisible()
}

test('send and merge both ways: every kind of item matches, and an edit tapped on B reaches A', async ({ browser, page }, info) => {
  test.setTimeout(150_000)
  const shot = (name) => path.join(SHOTS, `${info.project.name}-${name}.png`)
  const errors = []
  const a = await device(browser, page, { storage: seed('a', 1), errors })
  const b = await device(browser, page, { storage: { ...seed('b', 2), 'kaffe.timer.sound': 'off' }, errors })
  for (const [p, id] of [[a, 'chat-a'], [b, 'chat-b']]) {
    await close(await openBackup(p)) // creates the chat store
    await putChat(p, id)
  }

  // The menu row and the version.
  await visible(a.getByRole('button', { name: 'Menu', exact: true })).click()
  await expect(a.getByRole('menuitem', { name: /Back up or restore/ })).toContainText('Sync by hand: send it all to another device')
  await expect(a.getByText('1.9.0')).toBeVisible()
  await a.keyboard.press('Escape')

  const dialog = await openBackup(a)
  await a.screenshot({ path: shot('home') })
  await close(dialog)
  const first = await send(a)
  expect(first.name).toMatch(/^kaffe-backup-\d{4}-\d\d-\d\d\.txt$/)
  expect(first.type).toBe('text/plain')
  await merge(b, first, shot('merged'))

  // Edits by tapping on B: archive A's coffee, rename A's plan.
  const mine = await myCoffees(b)
  await mine.getByRole('button', { name: /Coffee a/ }).first().click()
  await mine.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(mine.getByRole('button', { name: /Archived \(1\)/ })).toBeVisible()
  await mine.getByRole('button', { name: 'Close' }).click()
  await openLibrary(b)
  await visible(b.getByTestId('library-row').filter({ hasText: 'Plan a' }).getByRole('button', { name: 'More actions' })).click()
  await named(b, 'Rename').click()
  await b.getByRole('textbox', { name: 'Rename profile' }).fill('Renamed on B')
  await named(b, 'Save').click()
  await expect(visible(b.getByText('Renamed on B'))).toBeVisible()
  await show(b, 'brew')

  const second = await send(b)
  await merge(a, second)
  await a.reload()
  await b.reload()

  const onA = await everything(a)
  expect(onA).toEqual(await everything(b))
  for (const key of [...Object.keys(LISTS), 'chats']) expect(onA[key], key).toHaveLength(2)
  expect(onA['kaffe.coffees.v1'][0]).toMatchObject({ id: 'c-a', archived: true })
  expect(onA['kaffe.library.v1'][0]).toMatchObject({ id: 'p-a', curveName: 'Renamed on B' })
  await openLibrary(a)
  await expect(visible(a.getByText('Renamed on B'))).toBeVisible()
  await show(a, 'brew')
  expect(await a.evaluate(() => localStorage.getItem('kaffe.timer.sound'))).toBeNull()

  // The same file again: nothing to do.
  const again = await openBackup(a)
  await pick(again, second.name, second.text)
  await again.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(again.getByText('Already up to date')).toBeVisible()
  await a.screenshot({ path: shot('uptodate') })

  expect(errors).toEqual([])
  await a.context().close()
  await b.context().close()
})

test('share closed, share failed, sent; what the file holds; wrong file', async ({ browser, page }, info) => {
  test.setTimeout(90_000)
  const shot = (name) => path.join(SHOTS, `${info.project.name}-${name}.png`)
  const a = await device(browser, page, { storage: { ...seed('a', 1), 'kaffe.ai.byok.v1': 'made-up-secret' } })
  const dialog = await openBackup(a)
  const sendButton = dialog.getByRole('button', { name: /^Send to another device/ })

  await a.evaluate(() => (window.__share.mode = 'closed'))
  await sendButton.click()
  await expect(dialog.getByRole('status')).toHaveText('Not sent. Nothing changed.')
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await a.screenshot({ path: shot('closed') })

  await a.evaluate(() => (window.__share.mode = 'failed'))
  await sendButton.click()
  await expect(dialog.getByRole('alert')).toContainText('Couldn’t send the file.')
  await a.screenshot({ path: shot('failed') })
  const [download] = await Promise.all([a.waitForEvent('download'), dialog.getByRole('button', { name: 'Download instead' }).click()])
  expect(download.suggestedFilename()).toMatch(/\.json$/)
  await expect(dialog.getByText('File downloaded')).toBeVisible()
  await close(dialog)

  await a.evaluate(() => (window.__share.mode = 'ok'))
  const file = await send(a)
  expect(await a.evaluate(() => window.__share.calls)).toBe(3) // closed, failed, sent
  expect(file.text).not.toContain('made-up-secret')
  const sent = await openBackup(a)
  await sent.getByRole('button', { name: /^Send to another device/ }).click()
  await expect(sent).toContainText('What you delete on one device is not deleted on the other.')
  await a.screenshot({ path: shot('sent') })
  await close(sent)

  const other = await openBackup(a)
  await pick(other, file.name, file.text)
  await expect(other).toContainText('In this file')
  await expect(other).toContainText('1roast plan')
  await expect(other).toContainText('What you delete on one device is not deleted on the other.')
  await a.screenshot({ path: shot('file') })
  await close(other)

  const wrong = await openBackup(a)
  await pick(wrong, 'x.txt', 'not a backup')
  await expect(wrong.getByRole('alert')).toHaveText('This file is damaged or is not from Kaffe. Nothing changed.')
  await expect(wrong.getByRole('button', { name: 'Choose another file' })).toBeVisible()
  await a.screenshot({ path: shot('wrong') })
  await a.context().close()
})

test('no sharing: Download takes its place; over 20 roasts is said; a failed merge changes nothing', async ({ browser, page }, info) => {
  test.setTimeout(90_000)
  const shot = (name) => path.join(SHOTS, `${info.project.name}-${name}.png`)
  const plan = (from) => JSON.stringify([{ id: 'p1', name: 'HUILA', curveName: 'Huila washed', favorite: false, createdAt: '2026-01-01T00:00:00.000Z', kproText: '', intent: {}, roasts: Array.from({ length: 15 }, (_, i) => ({ id: `r${from + i}`, at: new Date(Date.UTC(2026, 0, from + i)).toISOString() })) }])
  const a = await device(browser, page, { share: false, storage: { 'kaffe.library.v1': plan(1) } })
  const b = await device(browser, page, { share: false, storage: { 'kaffe.library.v1': plan(16), 'kaffe.coffees.v1': seed('b', 2)['kaffe.coffees.v1'] } })

  const dialog = await openBackup(a)
  await expect(dialog.getByRole('button', { name: /Send to another device|Download backup/ })).toHaveCount(0)
  await a.screenshot({ path: shot('noshare') })
  const [download] = await Promise.all([a.waitForEvent('download'), dialog.getByRole('button', { name: /^Download file to send/ }).click()])
  await expect(dialog).toContainText('Move the file there and save it.')
  await a.screenshot({ path: shot('downloaded') })
  const file = { name: download.suggestedFilename(), text: fs.readFileSync(await download.path(), 'utf8') }
  await close(dialog)

  const before = await b.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))
  await b.evaluate(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      if (k === 'kaffe.library.v1' && v.includes('"r11"')) throw new DOMException('full', 'QuotaExceededError')
      return set.call(this, k, v)
    }
  })
  const full = await openBackup(b)
  await pick(full, file.name, file.text)
  await full.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(full.getByRole('alert')).toContainText('Couldn’t merge')
  await b.screenshot({ path: shot('nomemory') })
  expect(await b.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))).toBe(before)
  await b.reload()

  const limit = await openBackup(b)
  await pick(limit, file.name, file.text)
  await limit.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(limit).toContainText('“Huila washed” had more than 20 roasts together. The newest 20 were kept.')
  await b.screenshot({ path: shot('limit') })
  expect(await b.evaluate(() => JSON.parse(localStorage.getItem('kaffe.library.v1'))[0].roasts.length)).toBe(20)
  await a.context().close()
  await b.context().close()
})

test('Spanish, by night: the dialog and the result', async ({ browser, page }, info) => {
  const shot = (name) => path.join(SHOTS, `${info.project.name}-${name}.png`)
  const a = await device(browser, page, { locale: 'es', theme: 'dark', storage: seed('a', 1) })
  const dialog = await openBackup(a, 'Menú', /Respaldo y restauración/)
  await expect(dialog).toContainText('Solo va a donde tú lo envíes.')
  await a.screenshot({ path: shot('es-home') })
  await dialog.getByRole('button', { name: /^Enviar a otro dispositivo/ }).click()
  await expect(dialog).toContainText('Lo que borres en un dispositivo no se borra en el otro.')
  await a.screenshot({ path: shot('es-sent') })
  const file = await a.evaluate(() => window.__share.files[0])
  await close(dialog, 'Cerrar')
  const again = await openBackup(a, 'Menú', /Respaldo y restauración/)
  await pick(again, file.name, file.text)
  await expect(again).toContainText('En este archivo')
  await a.screenshot({ path: shot('es-file') })
  await a.context().close()
})

test('a merge past a list limit keeps the newest taste notes and says so', async ({ browser, page }, info) => {
  const shot = (name) => path.join(SHOTS, `${info.project.name}-${name}.png`)
  const at = (n) => new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString()
  const notes = (from) => JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ at: at(from + 99 - i), lot: 'a', method: 'v60', balance: 'balanced', strength: 'right' })))
  const file = { name: 'kaffe-backup.json', text: JSON.stringify({ kind: 'kaffe.backup', version: 1, exportedAt: at(200), data: { 'kaffe.taste.v1': JSON.parse(notes(100)) } }) }
  for (const [locale, menu, title, button, line] of [
    ['en', 'Menu', /Back up or restore/, 'Merge', 'There were more than 120 taste notes together. The newest 120 were kept and older ones left out.'],
    ['es', 'Menú', /Respaldo y restauración/, 'Combinar', 'Había más de 120 notas de sabor en total. Quedaron las 120 más recientes y las más antiguas se dejaron fuera.'],
  ]) {
    const a = await device(browser, page, { locale, storage: { 'kaffe.taste.v1': notes(0) } })
    const dialog = await openBackup(a, menu, title)
    await pick(dialog, file.name, file.text)
    await dialog.getByRole('button', { name: button, exact: true }).click()
    await expect(dialog).toContainText(line)
    await a.screenshot({ path: shot(`${locale}-taste-limit`) })
    const kept = await a.evaluate(() => JSON.parse(localStorage.getItem('kaffe.taste.v1')).map((x) => x.at))
    expect(kept).toHaveLength(120)
    expect(kept[0]).toBe(at(199))
    expect(kept.at(-1)).toBe(at(80))
    await a.context().close()
  }
})
