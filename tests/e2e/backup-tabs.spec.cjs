// Backup dialog by keyboard (B1), missing chats (B2, B3), two open tabs (B4, B5), a reading corrected against
// 1.8.2 (B6), old backups (B7) and three Roast page texts (B8), on the real built app.
// QA_BASE_URL=<address of an older build> runs the "current" side on that build: used to show tests going red.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const { execFileSync, spawn } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { appURL, tempDir } = require('./run-build.cjs')

const ROOT = path.resolve(__dirname, '../..')
const SHOTS = path.join(ROOT, 'qa-artifacts/backup-tabs')
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' }

const EN = {
  locale: 'en', menu: 'Menu', title: 'Back up or restore', about: 'What is in the file', info: 'More information',
  send: /^Send to another device/, download: /^Download backup$/, folder: /folder/i, choose: /^(Open|Choose)/, close: 'Close', merge: 'Merge', replace: 'Replace everything',
  unread: 'Luci chats could not be read, so they are not in this file.',
  missing: 'Luci chats are missing from this file. Replace everything keeps the chats on this device.',
  now: 'Roast this now', newRoast: 'New roast', done: 'Done', plan: 'Plan', library: 'Library', end: 'End', save: 'Save to library',
  pill: '1 in Library', charge: 'Charge', two: '2 roasts', lastOne: 'Last roast', lastN: 'Last 2 roasts, oldest first', dots1: 'Last roast: ', dots2: 'Last 2 roasts: ',
}
const ES = {
  locale: 'es', menu: 'Menú', title: 'Respaldo y restauración', close: 'Cerrar', send: /^Enviar a otro dispositivo/,
  unread: 'No se pudieron leer los chats con Luci, así que no están en este archivo.',
  missing: 'A este archivo le faltan los chats con Luci. Reemplazar todo conserva los chats de este dispositivo.',
  now: 'Tostar ahora', newRoast: 'Nuevo tueste', done: 'Listo', plan: 'Planear', library: 'Biblioteca', end: 'Final',
  pill: '1 en Biblioteca', charge: 'Carga', two: '2 tuestes', lastOne: 'Último tueste', lastN: 'Últimos 2 tuestes, el más antiguo primero', dots1: 'Último tueste: ', dots2: 'Últimos 2 tuestes',
}

let base
const servers = []
const builds = {}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  base = await appURL()
})
test.afterAll(() => {
  for (const s of servers) {
    s.closeAllConnections()
    s.close()
  }
  servers.length = 0
})

/** A real older release (git tag), built into the run's scratch folder and served on its own address. */
async function oldApp(tag) {
  if (builds[tag]) return builds[tag]
  const tmp = tempDir(`old-${tag}-`)
  const src = path.join(tmp, 'src')
  const dist = path.join(tmp, 'dist')
  fs.mkdirSync(src)
  execFileSync('bash', ['-c', 'git -C "$1" archive "$2" | tar -x -C "$3"', '-', ROOT, tag, src])
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(src, 'node_modules'))
  await new Promise((resolve, reject) => {
    const b = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'], { cwd: src, stdio: 'ignore' })
    b.on('close', (code) => (code ? reject(new Error(`build of ${tag} failed`)) : resolve()))
  })
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html'
    fs.readFile(path.join(dist, path.normalize(`/${rel}`)), (err, body) => {
      if (err) return res.writeHead(404).end()
      res.writeHead(200, { 'content-type': MIME[path.extname(rel)] || 'application/octet-stream' }).end(body)
    })
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  servers.push(server)
  return (builds[tag] = `http://127.0.0.1:${server.address().port}`)
}

const visible = (l) => l.filter({ visible: true }).first()
const named = (p, name) => visible(p.getByRole('button', { name, exact: true }).or(p.getByRole('tab', { name, exact: true })))

let opened = []
let errors = []
test.beforeEach(() => {
  opened = []
  errors = []
})
test.afterEach(async () => {
  for (const c of opened) await c.close()
  expect(errors, 'errors thrown by the app').toEqual([])
})

/** A new device: its own storage, the size of the project under test, a share menu and a folder picker that record. */
async function context(browser, info, { viewport } = {}) {
  const u = info.project.use
  const ctx = await browser.newContext({ viewport: viewport || u.viewport, userAgent: u.userAgent, deviceScaleFactor: u.deviceScaleFactor, isMobile: viewport ? false : u.isMobile, hasTouch: viewport ? false : u.hasTouch, acceptDownloads: true, serviceWorkers: 'block' })
  opened.push(ctx)
  await ctx.addInitScript(() => {
    window.__sent = []
    navigator.canShare = (d) => !!d?.files?.length
    navigator.share = async ({ files }) => void window.__sent.push(await files[0].text())
    window.showDirectoryPicker = async () => ({ getFileHandle: async () => ({ createWritable: async () => ({ write: async (d) => void window.__sent.push(d), close: async () => {} }) }) })
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream
    const getAll = IDBObjectStore.prototype.getAll
    IDBObjectStore.prototype.getAll = function (...a) {
      if (this.name === 'coachChats' && sessionStorage.getItem('qa.failChats')) throw new DOMException('broken', 'UnknownError')
      return getAll.apply(this, a)
    }
  })
  return ctx
}
async function tabOf(ctx, url, storage) {
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(url)
  if (storage) {
    await p.evaluate((s) => {
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }, { 'kaffe.mode': 'brew', 'kaffe.locale': 'en', 'kaffe.welcomed': '1', 'kaffe.brewStyle': 'tuned', ...storage })
    await p.reload()
  }
  return p
}
const device = async (browser, info, storage = {}, url = base, opts) => tabOf(await context(browser, info, opts), url, storage)
const stored = (p, key) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), key)

const chat = (id) => ({ id, area: 'brew', title: id, createdAt: 1, updatedAt: 2, attachments: [], messages: [{ role: 'user', content: `hello ${id}`, at: 1 }] })
const chats = (p, put = []) =>
  p.evaluate(
    (items) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('kaffe', 1)
        req.onupgradeneeded = () => req.result.createObjectStore('coachChats', { keyPath: 'id' })
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const tx = req.result.transaction('coachChats', 'readwrite')
          const store = tx.objectStore('coachChats')
          for (const c of items) store.put(c)
          const keys = store.getAllKeys()
          tx.oncomplete = () => (req.result.close(), resolve(keys.result.sort()))
        }
      }),
    put,
  )

const bag = { roastStyle: 'light', process: 'washed', flavors: [] }
const AT = '2026-12-01T10:00:00.000Z'
const coffee = (id, name = id) => ({ id, name, bag, createdAt: AT })
const plan = (id, name = id) => ({ id, name, curveName: name, favorite: false, createdAt: AT, kproText: '', intent: {}, roasts: [] })
const lot = (id, name = id) => ({ id, name, originId: 'colombia', varietyId: 'castillo', process: 'washed', altitudeM: 1700 })
const lists = (suffix) => ({ 'kaffe.coffees.v1': [coffee(`c-${suffix}`, `Coffee ${suffix}`)], 'kaffe.library.v1': [plan(`p-${suffix}`, `Plan ${suffix}`)], 'kaffe.green.v1': [lot(`g-${suffix}`, `Lot ${suffix}`)] })
const file = (data, extra = {}) => JSON.stringify({ kind: 'kaffe.backup', version: 1, exportedAt: AT, data, ...extra })

async function openBackup(p, w = EN) {
  await visible(p.getByRole('button', { name: w.menu, exact: true })).click()
  await p.getByRole('menuitem', { name: w.title }).click()
  const d = p.getByRole('dialog', { name: w.title })
  await expect(d).toBeVisible()
  return d
}
const pick = (d, text) => d.locator('input[type=file]').setInputFiles({ name: 'kaffe-backup.json', mimeType: 'application/json', buffer: Buffer.from(text) })
async function mergeNoReload(p, text) {
  const d = await openBackup(p)
  await pick(d, text)
  await d.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Merged')
  return d
}
async function merge(p, text) {
  const d = await mergeNoReload(p, text)
  await d.getByRole('button', { name: 'Reload to see it' }).click()
  await p.waitForLoadState('load')
}
async function replace(p, text, confirmText) {
  const d = await openBackup(p)
  await pick(d, text)
  let asked = ''
  p.once('dialog', (x) => ((asked = x.message()), void x.accept()))
  await d.getByRole('button', { name: 'Replace everything' }).click()
  await expect(d.getByText('Restored. Reload to see it.')).toBeVisible()
  if (confirmText) expect(asked).toMatch(confirmText)
  await d.getByRole('button', { name: 'Reload', exact: true }).click()
  await p.waitForLoadState('load')
}
async function download(p, d, name = /^(Download backup|Download file to send)/) {
  const [dl] = await Promise.all([p.waitForEvent('download'), d.getByRole('button', { name }).click()])
  return fs.readFileSync(await dl.path(), 'utf8')
}

// ---- B1 ----
/** Press Tab until the target has focus: the keyboard is the only way there. */
async function tabTo(p, target, what) {
  for (let i = 0; i < 120; i++) {
    if (await target.evaluate((el) => el === document.activeElement, null, { timeout: 2000 })) return
    await p.keyboard.press('Tab')
  }
  throw new Error(`Tab never reached ${what}`)
}
async function staysIn(p, dialogName, view) {
  const box = await p.getByRole('dialog', { name: dialogName }).elementHandle()
  const outside = []
  for (const key of ['Tab', 'Shift+Tab'])
    for (let i = 0; i < 20; i++) {
      await p.keyboard.press(key)
      const where = await box.evaluate((d) => {
        const a = document.activeElement
        return d.contains(a) ? null : `${a?.tagName} ${a?.getAttribute('aria-label') || a?.textContent?.slice(0, 30)}`
      })
      if (where) outside.push(`${key} #${i + 1}: ${where}`)
    }
  expect(outside, `${view}: presses that left the dialog`).toEqual([])
}

for (const mode of ['brew', 'roast']) {
  test(`B1 ${mode} page: keyboard only, focus stays in every view and returns to the menu button`, async ({ browser }, info) => {
    test.setTimeout(300_000)
    const p = await device(browser, info, { 'kaffe.mode': mode, ...lists('a') })
    p.on('filechooser', () => {}) // listening from the start: switched on at the key press, the picker can be missed on a busy machine
    const menu = visible(p.getByRole('button', { name: 'Menu', exact: true }))
    const dialog = p.getByRole('dialog', { name: EN.title })
    const open = async () => {
      await tabTo(p, menu, 'the menu button')
      await p.keyboard.press('Enter')
      await tabTo(p, p.getByRole('menuitem', { name: EN.title }), 'the menu item')
      await p.keyboard.press('Enter')
      await expect(dialog).toBeVisible()
    }
    const choose = async (button, text) => {
      await tabTo(p, button, 'the open-file button')
      const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15_000 }), p.keyboard.press('Enter')])
      await chooser.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) })
    }
    const closeButton = dialog.getByRole('button', { name: 'Close', exact: true })
    const opener = dialog.getByRole('button', { name: /^Merge or restore a file/ })
    const leave = async (how) => {
      if (how === 'Escape') await p.keyboard.press('Escape')
      else {
        await tabTo(p, closeButton, 'Close')
        await p.keyboard.press('Enter')
      }
      await expect(dialog).toBeHidden()
      await expect(menu, `focus after ${how}`).toBeFocused()
    }
    const shot = (n) => p.screenshot({ path: path.join(SHOTS, `${info.project.name}-b1-${mode}-${n}.png`) })

    // home; info on top
    await open()
    await staysIn(p, EN.title, 'home')
    const more = dialog.locator('button[aria-haspopup="dialog"]')
    await tabTo(p, more, 'the info button')
    await p.keyboard.press('Enter')
    const popup = p.getByRole('dialog', { name: EN.about })
    await expect(popup).toBeVisible()
    await staysIn(p, EN.about, 'info')
    await shot('info')
    await p.keyboard.press('Escape')
    await expect(popup).toBeHidden()
    await expect(dialog, 'Escape closed only the info').toBeVisible()
    await staysIn(p, EN.title, 'home after info')
    await leave('Escape')

    // file and error views, each left both ways
    for (const how of ['Escape', 'Close']) {
      await open()
      await choose(opener, file(lists('b')))
      await expect(dialog.getByRole('button', { name: 'Merge', exact: true })).toBeVisible()
      await staysIn(p, EN.title, 'file')
      if (how === 'Close') await shot('file')
      await leave(how)
      await open()
      await choose(opener, 'not a backup')
      await expect(dialog.getByRole('alert')).toBeVisible()
      await staysIn(p, EN.title, 'error')
      await leave(how)
    }

    // merged view: leaving reloads
    for (const how of ['Escape', 'Close']) {
      await open()
      await choose(opener, file(lists(how)))
      await tabTo(p, dialog.getByRole('button', { name: 'Merge', exact: true }), 'Merge')
      await p.keyboard.press('Enter')
      await expect(dialog.getByRole('status')).toContainText('Merged')
      await staysIn(p, EN.title, 'merged')
      if (how === 'Close') await shot('merged')
      if (how === 'Close') await tabTo(p, closeButton, 'Close')
      await Promise.all([p.waitForEvent('load'), p.keyboard.press(how === 'Escape' ? 'Escape' : 'Enter')])
      await expect(dialog).toBeHidden()
      // The app reloads here, so there is no earlier button to give focus back to; recorded, not judged.
      info.annotations.push({ type: `focus after ${how} on merged view`, description: await p.evaluate(() => document.activeElement?.tagName) })
    }
  })
}

// ---- B2, B3 ----
async function unreadableDevice(browser, info, w) {
  const p = await device(browser, info, { 'kaffe.locale': w.locale, ...lists('a') })
  await chats(p, [chat('chat-a')])
  await p.evaluate(() => sessionStorage.setItem('qa.failChats', '1'))
  await p.reload()
  return p
}

for (const w of [EN, ES]) {
  test(`B2 ${w.locale}: chats that cannot be read are said before sending and after share, download and folder`, async ({ browser }, info) => {
    test.setTimeout(90_000)
    const p = await unreadableDevice(browser, info, w)
    const es = w.locale === 'es'
    const names = { send: w.send, download: es ? /^Descargar (respaldo|copia)/ : /^Download backup/, folder: es ? /carpeta/i : /folder/i }
    for (const way of ['send', 'download', 'folder']) {
      const d = await openBackup(p, w)
      await expect(d.getByText(w.unread, { exact: true }), `before ${way}`).toBeVisible()
      if (way === 'send') await p.screenshot({ path: path.join(SHOTS, `${info.project.name}-b2-${w.locale}-before.png`) })
      let text
      if (way === 'download') text = await download(p, d, names.download)
      else {
        await d.getByRole('button', { name: names[way] }).click()
        await expect.poll(() => p.evaluate(() => window.__sent.length)).toBeGreaterThan(0)
        text = await p.evaluate(() => window.__sent.pop())
      }
      const out = JSON.parse(text)
      expect(out.chatsMissing, `mark in the ${way} file`).toBe(true)
      expect(out.idb).toBeUndefined()
      expect(out.data['kaffe.coffees.v1']).toHaveLength(1)
      // After the result there is exactly one such line.
      await expect(d.getByText(way === 'folder' ? /kaffe-backup-/ : /kaffe-backup-.*\.(txt|json)/)).toBeVisible()
      await expect(d.getByText(w.unread, { exact: true }), `after ${way}`).toHaveCount(1)
      await expect(d.getByText(w.unread, { exact: true })).toBeVisible()
      await p.screenshot({ path: path.join(SHOTS, `${info.project.name}-b2-${w.locale}-after-${way}.png`) })
      await d.getByRole('button', { name: w.close, exact: true }).click()
    }
  })

  test(`B2 ${w.locale}: no chats, or chats that read fine, give no such line`, async ({ browser }, info) => {
    for (const list of [[], [chat('chat-a')]]) {
      const p = await device(browser, info, { 'kaffe.locale': w.locale, ...lists('a') })
      await chats(p, list)
      await p.reload()
      const d = await openBackup(p, w)
      await d.getByRole('button', { name: w.send }).click()
      await expect.poll(() => p.evaluate(() => window.__sent.length)).toBe(1)
      await expect(d.getByText(/kaffe-backup-.*\.txt/)).toBeVisible()
      await expect(d.getByText(w.unread)).toHaveCount(0)
      const out = JSON.parse(await p.evaluate(() => window.__sent[0]))
      expect(out.chatsMissing).toBeUndefined()
      expect(out.idb?.coachChats?.length ?? 0).toBe(list.length)
    }
  })
}

test('B3: a marked file says so, keeps the chats on Merge and Replace; normal files behave as before', async ({ browser }, info) => {
  test.setTimeout(150_000)
  const a = await unreadableDevice(browser, info, EN)
  const marked = await download(a, await openBackup(a))

  for (const how of ['merge', 'replace']) {
    const b = await device(browser, info, lists('b'))
    await chats(b, [chat('chat-b')])
    const d = await openBackup(b)
    await pick(d, marked)
    await expect(d.getByText(EN.missing, { exact: true })).toBeVisible()
    await b.screenshot({ path: path.join(SHOTS, `${info.project.name}-b3-marked.png`) })
    await d.getByRole('button', { name: 'Close', exact: true }).click()
    if (how === 'merge') await merge(b, marked)
    else await replace(b, marked, /except Luci chats/)
    expect(await chats(b), `chats after ${how} of a marked file`).toEqual(['chat-b'])
    expect((await stored(b, 'kaffe.coffees.v1')).map((c) => c.id).sort()).toEqual(how === 'merge' ? ['c-a', 'c-b'] : ['c-a'])
  }
  for (const [label, extra, want] of [['with chats', { idb: { coachChats: [chat('chat-file')] } }, ['chat-file']], ['from a device without chats', {}, []]]) {
    const b = await device(browser, info, lists('b'))
    await chats(b, [chat('chat-b')])
    const d = await openBackup(b)
    await pick(d, file(lists('a'), extra))
    await expect(d.getByText(EN.missing)).toHaveCount(0)
    await d.getByRole('button', { name: 'Close', exact: true }).click()
    await replace(b, file(lists('a'), extra))
    expect(await chats(b), `chats after Replace with a normal file ${label}`).toEqual(want)
  }
  // 1.9.0 opens the new, marked file.
  const old = await device(browser, info, lists('b'), await oldApp('v1.9.0'))
  await visible(old.getByRole('button', { name: 'Menu', exact: true })).click()
  await expect(old.getByText('1.9.0')).toBeVisible()
  await old.keyboard.press('Escape')
  await merge(old, marked)
  expect((await stored(old, 'kaffe.coffees.v1')).map((c) => c.id).sort()).toEqual(['c-a', 'c-b'])
})

// ---- B4 ----
async function goMode(p, mode) {
  const label = mode === 'brew' ? 'Brew' : 'Roast'
  const rail = p.getByRole('tablist', { name: /.+/ }).getByRole('tab', { name: label, exact: true }).filter({ visible: true })
  if (await rail.count()) await rail.first().click()
  else {
    await visible(p.locator('button[aria-haspopup="menu"][aria-expanded]').filter({ hasText: /Brew|Roast/ })).click()
    await p.getByRole('menuitemradio', { name: label }).click()
  }
}
async function library(p) {
  await named(p, 'Library').click()
  return p.getByTestId(p.viewportSize().width >= 1024 ? 'library-layer' : 'library-sheet')
}
async function renamePlan(p, from, to) {
  const lib = await library(p)
  await lib.getByRole('button', { name: /^Plans/ }).or(lib.getByRole('tab', { name: /^Plans/ })).or(lib.getByRole('radio', { name: /^Plans/ })).filter({ visible: true }).first().click({ timeout: 2000 }).catch(() => {})
  const row = visible(lib.getByTestId('library-row').filter({ hasText: from }))
  await row.getByRole('button', { name: 'More actions' }).click()
  await row.getByRole('button', { name: 'Rename' }).click()
  await row.getByRole('textbox', { name: 'Rename profile' }).fill(to)
  await row.getByRole('button', { name: 'Save', exact: true }).click()
}
async function renameLot(p, to) {
  const lib = await library(p)
  await visible(lib.getByRole('button', { name: 'Green lots' }).or(lib.getByRole('tab', { name: 'Green lots' })).or(lib.getByRole('radio', { name: 'Green lots' }))).click()
  await visible(lib.getByRole('button', { name: 'Edit', exact: true })).click()
  await visible(p.getByRole('textbox', { name: 'Lot name' })).fill(to)
  await visible(lib.getByRole('button', { name: 'Save', exact: true })).click()
}
async function myCoffees(p) {
  await visible(p.getByRole('button', { name: /^My coffees/ }).or(p.getByTestId('tile-coffee'))).click()
  const mine = p.getByRole('dialog').filter({ has: p.getByRole('heading', { name: 'My coffees', exact: true }) })
  if (!(await mine.count())) await visible(p.getByRole('button', { name: /^My coffees/ })).click()
  await expect(mine).toBeVisible()
  return mine
}
async function renameCoffee(p, from, to) {
  const mine = await myCoffees(p)
  await mine.getByRole('button', { name: new RegExp(`^${from}`) }).first().click()
  await mine.getByRole('button', { name: 'Edit', exact: true }).click()
  await visible(p.getByRole('textbox', { name: 'Name', exact: true })).fill(to)
  await visible(p.getByRole('button', { name: 'Done', exact: true })).click()
  await p.keyboard.press('Escape')
  await expect(mine).toBeHidden()
}
/** Every id and name stored for the three lists, once both tabs are reloaded. */
async function afterReload(a, b) {
  await a.reload()
  await b.reload()
  const out = {}
  for (const [k, key, field] of [['coffees', 'kaffe.coffees.v1', 'name'], ['plans', 'kaffe.library.v1', 'curveName'], ['lots', 'kaffe.green.v1', 'name']]) out[k] = (await stored(b, key)).map((x) => x[field]).sort()
  return out
}

for (const variant of ['merge in tab 1', 'merge in tab 2', 'ordinary edits in tab 1']) {
  test(`B4 ${variant}: the other tab's edits erase nothing`, async ({ browser }, info) => {
    test.setTimeout(150_000)
    const ctx = await context(browser, info)
    const first = await tabOf(ctx, base, { ...lists('a'), 'kaffe.coffees.v1': [coffee('c-a', 'Coffee a'), coffee('c-z', 'Coffee z')], 'kaffe.library.v1': [plan('p-a', 'Plan a'), plan('p-z', 'Plan z')] })
    const second = await tabOf(ctx, base)
    const [writer, editor] = variant === 'merge in tab 2' ? [second, first] : [first, second]
    if (variant === 'ordinary edits in tab 1') {
      await renameCoffee(writer, 'Coffee z', 'Coffee from writer')
      await goMode(writer, 'roast')
      await renamePlan(writer, 'Plan z', 'Plan from writer')
    } else await mergeNoReload(writer, file(lists('merged'))) // its own tab is not reloaded either

    // The editor has been open since before: coffee first (its Brew page is the old one), then the Library.
    await editor.bringToFront()
    await renameCoffee(editor, 'Coffee a', 'Coffee edited')
    await goMode(editor, 'roast')
    await renamePlan(editor, 'Plan a', 'Plan edited')
    const size = editor.viewportSize()
    if (size.width < 1024) await editor.getByTestId('library-sheet').getByRole('button', { name: 'Close' }).click()
    else await named(editor, 'Plan').click()
    await renameLot(editor, 'Lot edited')
    await editor.screenshot({ path: path.join(SHOTS, `${info.project.name}-b4-${variant.replaceAll(' ', '-')}.png`) })

    const want = {
      'merge in tab 1': { coffees: ['Coffee edited', 'Coffee merged', 'Coffee z'], plans: ['Plan edited', 'Plan merged', 'Plan z'], lots: ['Lot edited', 'Lot merged'] },
      'ordinary edits in tab 1': { coffees: ['Coffee edited', 'Coffee from writer'], plans: ['Plan edited', 'Plan from writer'], lots: ['Lot edited'] },
    }
    expect(await afterReload(first, second)).toEqual(want[variant] || want['merge in tab 1'])
  })
}

// ---- B5 ----
const watchWrites = (p) =>
  p.evaluate(() => {
    if (window.__writes) return void (window.__writes.length = 0)
    window.__writes = []
    for (const fn of ['setItem', 'removeItem']) {
      const real = Storage.prototype[fn]
      Storage.prototype[fn] = function (key, ...a) {
        if (this === localStorage) window.__writes.push(key)
        return real.call(this, key, ...a)
      }
    }
  })
/** `own`: what the tab with a running roast saves by itself, every 10 s. Anything else is a write that should not be. */
async function quiet(a, b, label, own = []) {
  await a.waitForTimeout(1500)
  await watchWrites(a)
  await watchWrites(b)
  await a.waitForTimeout(4000)
  expect(await a.evaluate(() => window.__writes), `${label}: tab 1 writes in 4 idle s`).toEqual([])
  expect((await b.evaluate(() => window.__writes)).filter((k) => !own.includes(k)), `${label}: tab 2 writes in 4 idle s`).toEqual([])
}
const seconds = (t) => t.split(':').reduce((n, x) => n * 60 + Number(x), 0)

test('B5: a merge in tab 1 leaves a running roast, a brew timer and half-typed text alone', async ({ browser }, info) => {
  test.setTimeout(180_000)
  const ctx = await context(browser, info)
  const first = await tabOf(ctx, base, lists('a'))
  const second = await tabOf(ctx, base)
  const shot = (n) => second.screenshot({ path: path.join(SHOTS, `${info.project.name}-b5-${n}.png`) })
  const mergeFirst = async (suffix) => {
    await merge(first, file(lists(suffix)))
    await second.bringToFront()
    await second.waitForTimeout(1200)
  }

  await goMode(second, 'roast')
  await named(second, 'Roast this now').click()
  const primary = visible(second.getByTestId('roast-primary'))
  await primary.click() // Start
  await expect(primary).toHaveText('Charge')
  await primary.click() // Charge
  const clock = async () => seconds((await second.getByTestId('roast-clock').innerText()).split('\n')[0])
  await second.waitForTimeout(3000)
  const before = await clock()
  const label = await primary.innerText()
  await mergeFirst('one')
  expect(await clock()).toBeGreaterThan(before)
  expect(await primary.innerText()).toBe(label)
  await shot('roast')
  await quiet(first, second, 'during the roast', ['kaffe.listenSessions'])
  await second.getByRole('button', { name: 'Done', exact: true }).filter({ visible: true }).click()
  const plans = await stored(second, 'kaffe.library.v1')
  expect(plans.map((x) => x.curveName)).toEqual(expect.arrayContaining(['Plan a', 'Plan one']))
  expect(plans.flatMap((x) => x.roasts ?? [])).toHaveLength(1)

  await goMode(second, 'brew')
  await visible(second.getByRole('button', { name: /^Start/ })).click()
  const timer = second.getByRole('dialog').last()
  await expect(timer).toBeVisible()
  const start = timer.getByRole('button', { name: /^Start/ }).filter({ visible: true })
  if (await start.count()) await start.first().click()
  const time = async () => seconds((await timer.innerText()).match(/(\d{1,2}:\d\d)\s*of \d/)[1])
  await second.waitForTimeout(6000)
  const t0 = await time()
  const recipe = (await timer.innerText()).match(/\d+ g · \d+ g · [^\n]+/)[0]
  await shot('timer-before')
  await mergeFirst('two')
  await expect(timer).toBeVisible()
  const t1 = await time()
  await second.waitForTimeout(2100)
  const t2 = await time()
  expect(t2, `timer still running: ${t0} -> ${t1} -> ${t2}`).not.toBe(t1)
  expect((await timer.innerText()).match(/\d+ g · \d+ g · [^\n]+/)[0]).toBe(recipe)
  expect(t1, 'elapsed time went on through the merge, not back to zero').toBeGreaterThan(t0)
  await shot('timer-after')
  await quiet(first, second, 'during the timer')

  await second.reload()
  const mine = await myCoffees(second)
  await mine.getByRole('button', { name: '+ New coffee' }).click()
  await second.getByRole('dialog').locator('select').filter({ has: second.locator('option[value=natural]') }).selectOption('natural')
  const name = second.getByRole('dialog').getByTestId('save-coffee').getByRole('textbox', { name: 'Name' })
  await name.fill('Half typ')
  await mergeFirst('three')
  await expect(name).toHaveValue('Half typ')
  await shot('typing')
  await second.getByRole('dialog').getByTestId('save-coffee').getByRole('button', { name: 'Save to My coffees' }).click()
  const names = (await stored(second, 'kaffe.coffees.v1')).map((c) => c.name)
  expect(names).toEqual(expect.arrayContaining(['Coffee a', 'Coffee one', 'Coffee two', 'Coffee three', 'Half typ']))
  await quiet(first, second, 'at the end')
})

// ---- B6 ----
const BREW_AT = new Date(Date.now() - 3_600_000).toISOString()
const brewed = {
  'kaffe.coffees.v1': [coffee('c1', 'Shared bag')],
  'kaffe.journal.v1': [{ at: BREW_AT, lot: 'coffee:c1', method: 'v60', recipe: 'V60', doseG: 15, waterG: 250, ratio: 16.7, grind: 'medium' }],
  'kaffe.brew.rate': { at: BREW_AT, lot: 'coffee:c1', done: true },
}
const entry = async (p) => (await stored(p, 'kaffe.journal.v1'))[0]
async function measure(p, value) {
  await p.reload()
  const mine = await myCoffees(p)
  await mine.getByRole('button', { name: 'Use', exact: true }).click()
  await mine.getByRole('button', { name: 'Close' }).click()
  await expect(mine).toBeHidden()
  await visible(p.getByRole('button', { name: /Measure/ })).click()
  await visible(p.getByPlaceholder('1.30')).fill(value)
  await p.getByRole('button', { name: 'Save cup', exact: true }).click()
  await expect.poll(async () => (await entry(p)).extract?.reading).toBe(Number(value))
  await p.reload()
}
const send = async (p) => {
  const d = await openBackup(p)
  const text = await download(p, d)
  await d.getByRole('button', { name: 'Close', exact: true }).click()
  return text
}
const KEPT = /1 older item differs and has no edit date/

test('B6: this device’s reading stays against a 1.8.2 one and the line counts 1', async ({ browser }, info) => {
  test.setTimeout(240_000)
  const here = await device(browser, info, brewed)
  const old = await device(browser, info, brewed, await oldApp('v1.8.2'))
  await measure(here, '1.30')
  await measure(old, '1.50')
  expect((await entry(here)).extractAt).toBeTruthy()
  expect((await entry(old)).extractAt, '1.8.2 saves no time').toBeUndefined()
  const d = await mergeNoReload(here, await send(old))
  await here.screenshot({ path: path.join(SHOTS, `${info.project.name}-b6-old.png`) })
  expect((await entry(here)).extract.reading).toBe(1.3)
  await expect(d.getByText(KEPT)).toBeVisible()
})

test('B6: between two new devices the later reading wins and nothing is counted', async ({ browser }, info) => {
  test.setTimeout(150_000)
  const a = await device(browser, info, brewed)
  const b = await device(browser, info, brewed)
  await measure(a, '1.30')
  await measure(b, '1.50') // later
  const older = await send(a)
  const d = await mergeNoReload(a, await send(b))
  expect((await entry(a)).extract.reading).toBe(1.5)
  await expect(d.getByText(/edit date/)).toHaveCount(0)
  const e = await openAfter(b, older)
  expect((await entry(b)).extract.reading).toBe(1.5)
  await expect(e.getByText(/edit date/)).toHaveCount(0)
})
async function openAfter(p, text) {
  const d = await openBackup(p)
  await pick(d, text)
  await d.getByRole('button', { name: 'Merge', exact: true }).click()
  await expect(d.getByRole('status')).toBeVisible()
  return d
}

// ---- B7 ----
for (const tag of ['v1.8.2', 'v1.9.0']) {
  test(`B7: a backup made by ${tag} restores by Merge and by Replace`, async ({ browser }, info) => {
    test.setTimeout(240_000)
    const old = await device(browser, info, lists('old'), await oldApp(tag))
    await chats(old, [chat('chat-old')])
    await old.reload()
    const backup = await send(old)
    expect(JSON.parse(backup).idb.coachChats).toHaveLength(1)
    for (const how of ['merge', 'replace']) {
      const now = await device(browser, info, lists('b'))
      await chats(now, [chat('chat-b')])
      if (how === 'merge') await merge(now, backup)
      else await replace(now, backup)
      const ids = async (k) => (await stored(now, k)).map((x) => x.id).sort()
      const want = (p) => (how === 'merge' ? [`${p}-b`, `${p}-old`] : [`${p}-old`])
      expect(await ids('kaffe.coffees.v1'), how).toEqual(want('c'))
      expect(await ids('kaffe.library.v1'), how).toEqual(want('p'))
      expect(await ids('kaffe.green.v1'), how).toEqual(want('g'))
      expect(await chats(now), how).toEqual(how === 'merge' ? ['chat-b', 'chat-old'] : ['chat-old'])
    }
  })
}

// ---- B8 ----
const SIZES = { desktop: { width: 1280, height: 720 }, tablet: { width: 834, height: 1194 }, phone: { width: 412, height: 915 } }
const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

for (const w of [EN, ES]) {
  test(`B8 ${w.locale}: pill, one-roast log and the finished clock's End`, async ({ browser }, info) => {
    test.setTimeout(150_000)
    const u = info.project.use
    const c = await browser.newContext({ viewport: SIZES[info.project.name], isMobile: u.isMobile, hasTouch: u.hasTouch, userAgent: u.userAgent, serviceWorkers: 'block' })
    opened.push(c)
    await c.addInitScript((l) => {
      localStorage.setItem('kaffe.mode', 'roast')
      localStorage.setItem('kaffe.locale', l)
      localStorage.setItem('kaffe.welcomed', '1')
      navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream
    }, w.locale)
    const p = await c.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    await p.clock.install()
    await p.goto(base)
    await expect(p.getByTestId('chart-stage')).toBeVisible()
    const wide = p.viewportSize().width >= 1024
    const shot = (n) => p.screenshot({ path: path.join(SHOTS, `${info.project.name}-b8-${w.locale}-${n}.png`) })
    const modeTab = (n) => p.getByTestId('mode-bar').getByRole('tab', { name: n, exact: true })
    const panel = p.getByTestId(wide ? 'library-layer' : 'library-sheet')
    const primary = visible(p.getByTestId('roast-primary'))

    const roast = async (n) => {
      await named(p, w.now).click()
      const again = p.getByRole('button', { name: w.newRoast, exact: true }).filter({ visible: true })
      if (await again.count()) await again.first().click()
      await primary.click() // Start
      await expect(primary).toHaveText(w.charge)
      await primary.click() // Charge
      await p.clock.fastForward('25:00') // past any planned end
      await primary.click() // first crack
      await primary.click() // drop
      const time = (await p.getByTestId('roast-clock').innerText()).split('\n')[0]
      expect(time).toMatch(/^2\d:\d\d$/)
      // Every place on the finished screen that names the end with a time gives the stop time.
      const ends = await p.getByText(w.end, { exact: true }).filter({ visible: true }).evaluateAll((els) => els.map((e) => e.parentElement.innerText).filter((t) => /\d:\d\d/.test(t)))
      ends.push(...(await p.getByText(new RegExp(`\\b${w.end} \\d+:\\d\\d`)).filter({ visible: true }).allInnerTexts())) // the phone's one-line form
      expect(ends.length, 'places showing End with a time').toBeGreaterThan(0)
      for (const t of ends) expect(t.replace(/\s+/g, ' ')).toContain(time)
      await shot(`finished-${n}`)
      const endS = (await stored(p, 'kaffe.library.v1'))[0].roasts.at(-1).endS
      expect([clockText(endS), clockText(Math.round(endS))], 'stored end matches the clock').toContain(time)
      return time
    }
    const card = async (n, line, dots) => {
      await modeTab(w.plan).click()
      const scope = wide ? p.getByTestId('plan-cards') : p
      if (!wide) await p.getByTestId('roast-tile-log').click()
      await expect(visible(scope.getByText(line, { exact: true }))).toBeVisible()
      await expect(visible(scope.getByTestId('roast-dots'))).toHaveAttribute('aria-label', new RegExp(`^${dots}`))
      await shot(`log-${n}`)
      if (!wide) await p.keyboard.press('Escape')
    }
    const libraryRow = async (count, times) => {
      await modeTab(w.library).click()
      const row = panel.getByTestId('library-row')
      await expect(row).toHaveCount(1)
      await expect(row.getByText(new RegExp(`· ${count}$`))).toBeVisible()
      await shot('library')
      await row.getByRole('button', { name: /: / }).first().click()
      const records = await visible(p.getByTestId('library-detail')).getByTestId('roast-record').allInnerTexts()
      for (const t of times) expect(records.join(' | ').replace(/\s+/g, ' ')).toContain(`${w.end} ${t}`)
      await shot('records')
      if (!wide) await panel.getByRole('button', { name: w.close, exact: true }).click()
    }

    const t1 = await roast(1)
    await card(1, w.lastOne, w.dots1)
    const t2 = await roast(2) // the same plan again: still one Library entry
    await modeTab(w.plan).click()
    if (wide) await expect(p.getByTestId('roast-banner').getByRole('button', { name: w.pill })).toBeVisible()
    else await expect(p.getByText(/\b(1|2) (roasts|tuestes)\b/).filter({ visible: true }), 'no "N roasts" pill on narrow screens').toHaveCount(0)
    await shot('plan-twice')
    await card('twice', w.lastOne, w.dots1) // the log counts Library entries, as before
    await libraryRow(w.two, [t1, t2])

    // A second entry of the same lot: two in the log, worded as before.
    await p.evaluate(() => {
      const [x] = JSON.parse(localStorage.getItem('kaffe.library.v1'))
      localStorage.setItem('kaffe.library.v1', JSON.stringify([x, { ...x, id: `${x.id}-2` }]))
    })
    await p.reload()
    await card(2, w.lastN, w.dots2)
  })
}
