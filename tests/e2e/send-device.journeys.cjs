// "Send to another device", acceptance criteria S1–S8, on the built app. Two browser contexts are the two devices.
// Used by two thin specs: e2e/send-device.spec.ts (CI, computer) and tests/e2e/send-device-qa.spec.cjs
// (factory-e2e: computer, tablet, phone, plus the checks that need the 1.8.2 build).
// The expected texts are written out here on purpose: read from src/i18n they would follow a wrong change.
// SEND_DIST=<folder> serves another build (factory spec only): used to show each test going red.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const LIVE = '67442f0' // Kaffe 1.8.2, the live version when this delivery was made
const AI_KEY = 'sk-qa-made-up-0123456789abcdef'
const T = {
  menu: 'Menu',
  backup: /Back up or restore/,
  send: /^Send to another device/,
  download: /^(Download backup|Download file to send)/,
  onlyWhereEn: 'It goes only where you send it.',
  noDeleteEn: 'What you delete on one device is not deleted on the other.',
  onlyWhereEs: 'Solo va a donde tú lo envíes.',
  noDeleteEs: 'Lo que borres en un dispositivo no se borra en el otro.',
}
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

const day = (n) => new Date(Date.UTC(2026, 0, n, 10)).toISOString()
const bag = { roastStyle: 'light', process: 'washed', flavors: [] }
const coffee = (id, name) => ({ id, name, bag, createdAt: day(1) })
const recipe = (id, name) => ({ id, name, method: 'v60', flavor: '', mechanic: '', origin: 'You', coffeeG: 15, ratioN: 16, wantedC: 94, timeS: 180, grind: 'medium', steps: [], createdAt: day(1), updatedAt: day(1) })
const plan = (id, name, roasts) => ({ id, name: name.toUpperCase(), curveName: name, favorite: false, createdAt: day(1), kproText: '', intent: {}, roasts })
const lot = (id, name) => ({ id, name, originId: 'ethiopia', varietyId: 'heirloom', process: 'washed', leftG: 500 })
const chat = (id, title) => ({ id, area: 'brew', title, createdAt: 1, updatedAt: 2, attachments: [], messages: [{ role: 'user', content: `hello from ${id}`, at: 1 }] })

/** One item of every kind that only this device has, plus a plan both have, each with its own roast. */
function everyKind(d, n) {
  return {
    'kaffe.coffees.v1': [coffee(`c-${d}`, `Coffee ${d}`)],
    'kaffe.journal.v1': [{ at: day(n), lot: `coffee:c-${d}`, method: 'v60', recipe: `Brew ${d}`, doseG: 15, waterG: 250, ratio: 16.7, grind: 'medium' }],
    'kaffe.taste.v1': [{ at: day(n), lot: `coffee:c-${d}`, method: 'v60', balance: 'balanced', strength: 'right' }],
    'kaffe.brew.mine.v1': [recipe(`u-${d}`, `Recipe ${d}`)],
    'kaffe.extract.v1': [{ at: day(n), method: 'v60', tds: 1.35, ey: 20 }],
    'kaffe.library.v1': [
      plan(`p-${d}`, `Plan ${d}`, [{ id: `r-${d}`, at: day(n) }]),
      // The same roast on both; only device B has imported its log.
      plan('p-both', 'Plan both', [{ id: 'r-shared', at: day(1), ...(d === 'b' ? { logName: 'b.klog', logFcS: 431 } : {}) }, { id: `r-both-${d}`, at: day(n + 1) }]),
    ],
    'kaffe.green.v1': [lot(`g-${d}`, `Lot ${d}`)],
    'kaffe.cupping.v1': [{ id: `k-${d}`, roastId: `p-${d}`, cuppedOn: day(n).slice(0, 10), kind: 'affective', ratings: { flavor: 6 } }],
    'kaffe.listenSessions': [{ id: `s-${d}`, startedAt: day(n), alerts: [], marks: [], trace: [] }],
  }
}
const asStorage = (lists) => Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, JSON.stringify(v)]))

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' }

exports.define = function define({ test, expect, factory }) {
  test.use({ actionTimeout: 10_000 }) // a missing control fails with its name, not with the whole test's time
  let server
  let base
  let tmp
  let newDist
  let oldDist
  const site = { dir: null }

  test.beforeAll(async ({}, info) => {
    if (!factory) {
      base = info.project.use.baseURL
      return
    }
    test.setTimeout(300_000)
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kaffe-send-'))
    const vite = path.join(ROOT, 'node_modules/vite/bin/vite.js')
    newDist = process.env.SEND_DIST
    if (!newDist) {
      newDist = path.join(tmp, 'new')
      execFileSync(process.execPath, [vite, 'build', '--outDir', newDist, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore' })
    }
    const old = path.join(tmp, 'live-src')
    fs.mkdirSync(old)
    execFileSync('bash', ['-c', `git -C "$1" archive ${LIVE} | tar -x -C "$2"`, '-', ROOT, old])
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(old, 'node_modules'))
    oldDist = path.join(tmp, 'live')
    execFileSync(process.execPath, [vite, 'build', '--outDir', oldDist, '--emptyOutDir'], { cwd: old, stdio: 'ignore' })
    // One origin whose build can be swapped: the way an update reaches a device that already holds data.
    server = http.createServer((req, res) => {
      const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html'
      const file = path.join(site.dir, path.normalize(`/${rel}`))
      fs.readFile(file, (err, body) => {
        if (err) return res.writeHead(404).end()
        res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body)
      })
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${server.address().port}`
  })
  test.beforeEach(() => {
    site.dir = newDist
  })
  test.afterAll(() => {
    server?.closeAllConnections()
    server?.close()
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true })
  })

  const visible = (locator) => locator.filter({ visible: true }).first()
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

  /** A new device: its own storage, the size and touch of the project under test, a share menu that records. */
  async function device(browser, info, { storage = {}, share = true, locale = 'en' } = {}) {
    const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = info.project.use
    const context = await browser.newContext({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, acceptDownloads: true, serviceWorkers: 'block' })
    opened.push(context)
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
    }, { 'kaffe.mode': 'brew', 'kaffe.locale': locale, 'kaffe.brewStyle': 'tuned', 'kaffe.welcomed': '1', ...storage })
    await p.reload()
    return p
  }

  async function show(p, mode) {
    await p.evaluate((m) => localStorage.setItem('kaffe.mode', m), mode)
    await p.reload()
  }
  async function openMenu(p, menu = T.menu) {
    await visible(p.getByRole('button', { name: menu, exact: true })).click()
  }
  async function openBackup(p, menu = T.menu, title = T.backup) {
    await openMenu(p, menu)
    await p.getByRole('menuitem', { name: title }).click()
    return p.getByRole('dialog', { name: title })
  }
  const close = (dialog, name = 'Close') => dialog.getByRole('button', { name, exact: true }).click()
  const pick = (dialog, file) => dialog.locator('input[type=file]').setInputFiles({ name: file.name, mimeType: file.name.endsWith('.txt') ? 'text/plain' : 'application/json', buffer: Buffer.from(file.text) })

  async function send(p) {
    const dialog = await openBackup(p)
    await dialog.getByRole('button', { name: T.send }).click()
    await expect(dialog.getByText('File shared')).toBeVisible()
    const file = await p.evaluate(() => window.__share.files.at(-1))
    await close(dialog)
    return file
  }
  /** Open the file, merge it, and leave the result on screen. */
  async function mergeInto(p, file) {
    const dialog = await openBackup(p)
    await pick(dialog, file)
    await dialog.getByRole('button', { name: 'Merge', exact: true }).click()
    await expect(dialog.getByRole('status')).toBeVisible()
    return dialog
  }
  async function merge(p, file) {
    const dialog = await mergeInto(p, file)
    await expect(dialog.getByRole('status')).toContainText('Merged')
    await dialog.getByRole('button', { name: 'Reload to see it' }).click()
    await p.waitForLoadState('load')
  }

  const chatStore = (p, put) =>
    p.evaluate(
      (items) =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('kaffe')
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            const tx = req.result.transaction('coachChats', items.length ? 'readwrite' : 'readonly')
            const store = tx.objectStore('coachChats')
            for (const c of items) store.put(c)
            const all = store.getAll()
            tx.oncomplete = () => (req.result.close(), resolve(all.result))
          }
        }),
      put,
    )
  async function putChats(p, items) {
    await close(await openBackup(p)) // the app creates its chat store
    await chatStore(p, items)
  }

  /** Every item of every kind, in an order both devices share. */
  async function everything(p) {
    const raw = await p.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, JSON.parse(localStorage.getItem(k) || '[]')])), Object.keys(LISTS))
    raw.chats = await chatStore(p, [])
    const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v)
    for (const [key, list] of Object.entries(raw)) {
      const id = (x) => (LISTS[key] || ['id']).map((f) => x[f]).join('|')
      raw[key] = sorted(list).sort((a, b) => id(a).localeCompare(id(b)))
      if (key === 'kaffe.library.v1') for (const item of raw[key]) item.roasts?.sort((a, b) => a.id.localeCompare(b.id))
    }
    return raw
  }
  const ids = (all) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.map((x) => (LISTS[k] || ['id']).map((f) => x[f]).join('|'))]))
  const byId = (list, id) => list.find((x) => x.id === id)
  const snapshot = async (p) => ({ storage: await p.evaluate(() => Object.fromEntries(Object.entries(localStorage))), chats: await chatStore(p, []) })

  // ---- Screens, reached and edited by tapping ----
  async function myCoffees(p) {
    await show(p, 'brew')
    await visible(p.getByRole('button', { name: /^My coffees/ })).or(visible(p.getByTestId('tile-coffee'))).first().click()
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
    await expect.poll(() => p.evaluate(() => localStorage.getItem('kaffe.coffees.v1'))).toContain(to)
  }
  async function openLibrary(p) {
    await show(p, 'roast')
    await named(p, 'Library').click()
  }
  async function renamePlan(p, from, to) {
    await openLibrary(p)
    await visible(p.getByTestId('library-row').filter({ hasText: from }).getByRole('button', { name: 'More actions' })).click()
    await named(p, 'Rename').click()
    await p.getByRole('textbox', { name: 'Rename profile' }).fill(to)
    await named(p, 'Save').click()
    await expect(visible(p.getByText(to))).toBeVisible()
  }
  async function greenLots(p) {
    await openLibrary(p)
    // The page has a second "Green lots" link behind the Library: take the switch inside it.
    const library = p.getByTestId(p.viewportSize().width >= 1024 ? 'library-layer' : 'library-sheet')
    await library.getByRole('button', { name: 'Green lots', exact: true }).or(library.getByRole('tab', { name: 'Green lots', exact: true })).first().click()
  }
  async function renameLot(p, to) {
    await greenLots(p)
    await visible(p.getByRole('button', { name: 'Edit', exact: true })).click()
    await visible(p.getByRole('textbox', { name: 'Lot name' })).fill(to)
    await named(p, 'Save').click()
    await expect(visible(p.getByText(to, { exact: true }))).toBeVisible()
  }
  async function renameRecipe(p, from, to) {
    await show(p, 'brew')
    // Computer: the recipe list opens from the "N recipes" button. Narrower screens show it as a row of tabs.
    const list = p.getByRole('button', { name: /^\d+ recipes/ }).filter({ visible: true })
    if (await list.count()) await list.first().click()
    await visible(p.getByRole('tab', { name: new RegExp(from) }).or(p.getByRole('button', { name: new RegExp(from) }))).click()
    await visible(p.getByRole('button', { name: 'Edit', exact: true })).click()
    const name = visible(p.getByPlaceholder('Name this recipe'))
    await name.fill(to)
    await visible(p.getByRole('button', { name: 'Save', exact: true })).click()
    await expect.poll(() => p.evaluate(() => localStorage.getItem('kaffe.brew.mine.v1'))).toContain(to)
  }

  // ---- Criteria ----
  test('S1: Send hands the whole file to the share menu; closing it is no error; without sharing, Download is there', async ({ browser }, info) => {
    test.setTimeout(90_000)
    const a = await device(browser, info, { storage: asStorage(everyKind('a', 2)) })
    await putChats(a, [chat('chat-a', 'Chat a')])
    const dialog = await openBackup(a)
    const button = dialog.getByRole('button', { name: T.send })
    await expect(button).toBeVisible({ timeout: 5000 })

    await a.evaluate(() => (window.__share.mode = 'closed'))
    await button.click()
    await expect(dialog.getByRole('status')).toHaveText('Not sent. Nothing changed.')
    await expect(dialog.getByRole('alert')).toHaveCount(0)

    await a.evaluate(() => (window.__share.mode = 'failed'))
    await button.click()
    await expect(dialog.getByRole('alert')).toContainText('Couldn’t send the file.')
    const [instead] = await Promise.all([a.waitForEvent('download'), dialog.getByRole('button', { name: 'Download instead' }).click()])
    expect(fs.readFileSync(await instead.path(), 'utf8')).toContain('"c-a"')
    await close(dialog)

    await a.evaluate(() => (window.__share.mode = 'ok'))
    const file = await send(a)
    expect(await a.evaluate(() => window.__share.calls)).toBe(3) // closed, failed, sent
    expect(file.name).toMatch(/^kaffe-backup-\d{4}-\d\d-\d\d\.txt$/)
    expect(file.type).toBe('text/plain')
    const sent = JSON.parse(file.text)
    for (const key of Object.keys(LISTS)) expect(sent.data[key]?.length, key).toBeGreaterThan(0)
    expect(sent.idb.coachChats.map((c) => c.id)).toEqual(['chat-a'])

    const c = await device(browser, info, { share: false, storage: asStorage(everyKind('a', 2)) })
    const plain = await openBackup(c)
    await expect(plain.getByRole('button', { name: T.send })).toHaveCount(0)
    const [download] = await Promise.all([c.waitForEvent('download'), plain.getByRole('button', { name: /^Download file to send/ }).click()])
    expect(fs.readFileSync(await download.path(), 'utf8')).toContain('"c-a"')
    expect(await c.evaluate(() => window.__share.calls)).toBe(0)
  })

  test('S2: the other device says what is in the file before changing anything, then merges it', async ({ browser }, info) => {
    test.setTimeout(90_000)
    const a = await device(browser, info, { storage: asStorage(everyKind('a', 2)) })
    await putChats(a, [chat('chat-a', 'Chat a')])
    const file = await send(a)
    const b = await device(browser, info, { storage: asStorage({ 'kaffe.coffees.v1': [coffee('c-b', 'Coffee b')] }) })
    await putChats(b, [])
    const before = await snapshot(b)

    const dialog = await openBackup(b)
    await expect(dialog.locator('input[type=file]')).toHaveAttribute('accept', /(^|,)\.txt(,|$)/)
    await pick(dialog, file)
    const inFile = dialog.getByRole('list', { name: 'In this file' }).getByRole('listitem')
    await expect(inFile).toHaveText(['1coffee', '1journal entry', '1recipe', '1taste note', '2roast plans', '3roasts', '1green lot', '1cupping note', '1Luci chat'])
    expect(await snapshot(b), 'nothing changes before Merge').toEqual(before)
    await dialog.getByRole('button', { name: 'Merge', exact: true }).click()
    await expect(dialog.getByRole('status')).toContainText('Merged')
    const added = dialog.getByRole('list', { name: 'Added' }).getByRole('listitem')
    await expect(added).toHaveText(['1coffee', '1journal entry', '1recipe', '1taste note', '2roast plans', '3roasts', '1green lot', '1cupping note', '1Luci chat'])
    expect(ids(await everything(b))['kaffe.coffees.v1']).toEqual(['c-a', 'c-b'])
  })

  test('S3: A to B and back: both hold everything once, after a reload, and the same file again changes nothing', async ({ browser }, info) => {
    test.setTimeout(120_000)
    const a = await device(browser, info, { storage: asStorage(everyKind('a', 2)) })
    const b = await device(browser, info, { storage: asStorage(everyKind('b', 5)) })
    await putChats(a, [chat('chat-a', 'Chat a')])
    await putChats(b, [chat('chat-b', 'Chat b')])
    await merge(b, await send(a))
    const back = await send(b)
    await merge(a, back)
    await a.reload()
    await b.reload()

    const onA = await everything(a)
    expect(onA).toEqual(await everything(b))
    const both = (p) => [`${p}-a`, `${p}-b`]
    const found = ids(onA)
    expect(found['kaffe.coffees.v1']).toEqual(both('c'))
    expect(found['kaffe.brew.mine.v1']).toEqual(both('u'))
    expect(found['kaffe.library.v1']).toEqual(['p-a', 'p-b', 'p-both'])
    expect(found['kaffe.green.v1']).toEqual(both('g'))
    expect(found['kaffe.cupping.v1']).toEqual(both('k'))
    expect(found['kaffe.listenSessions']).toEqual(both('s'))
    expect(found.chats).toEqual(both('chat'))
    for (const key of ['kaffe.journal.v1', 'kaffe.taste.v1', 'kaffe.extract.v1']) expect(found[key], key).toHaveLength(2)
    const roasts = byId(onA['kaffe.library.v1'], 'p-both').roasts
    expect(roasts.map((r) => r.id)).toEqual(['r-both-a', 'r-both-b', 'r-shared'])
    expect(byId(roasts, 'r-shared'), 'the log imported on B').toMatchObject({ logName: 'b.klog', logFcS: 431 })

    // Seen on the screen, not only in storage.
    const mine = await myCoffees(a)
    for (const name of ['Coffee a', 'Coffee b']) await expect(mine.getByText(name, { exact: true })).toBeVisible()
    await openLibrary(a)
    for (const name of ['Plan a', 'Plan b', 'Plan both']) await expect(visible(a.getByText(name, { exact: true }))).toBeVisible()
    await greenLots(a)
    for (const name of ['Lot a', 'Lot b']) await expect(visible(a.getByText(name, { exact: true }))).toBeVisible()

    await show(a, 'brew') // on narrow screens the Library sheet covers the menu
    const once = await snapshot(a)
    const again = await mergeInto(a, back)
    await expect(again.getByRole('status')).toContainText('Already up to date')
    expect(await snapshot(a)).toEqual(once)
  })

  test('S4: 15 and 15 roasts of one plan become the newest 20 on both devices, and it says so', async ({ browser }, info) => {
    test.setTimeout(90_000)
    const fifteen = (from) => asStorage({ 'kaffe.library.v1': [plan('p1', 'Huila washed', Array.from({ length: 15 }, (_, i) => ({ id: `r${from + i}`, at: day(from + i) })))] })
    const a = await device(browser, info, { storage: fifteen(1) })
    const b = await device(browser, info, { storage: fifteen(16) })
    const newest = Array.from({ length: 20 }, (_, i) => `r${11 + i}`)
    const roastIds = async (p) => (await everything(p))['kaffe.library.v1'][0].roasts.map((r) => r.id)

    const dialog = await mergeInto(b, await send(a))
    await expect(dialog).toContainText('“Huila washed” had more than 20 roasts together. The newest 20 were kept.')
    await b.reload()
    expect(await roastIds(b)).toEqual(newest)
    await merge(a, await send(b))
    expect(await roastIds(a)).toEqual(newest)
  })

  test('S5: the later of two edits made by tapping wins, whichever way it travels; undated items stay', async ({ browser }, info) => {
    test.setTimeout(180_000)
    // As 1.8.2 stored them: no edit time (recipes always had one). "old-*" differ between A and B.
    const seed = (who) =>
      asStorage({
        'kaffe.coffees.v1': [coffee('c1', 'Shared coffee'), coffee('old-c', `Old coffee of ${who}`)],
        'kaffe.library.v1': [plan('p1', 'Shared plan', []), plan('old-p', `Old plan of ${who}`, [])],
        'kaffe.green.v1': [lot('g1', 'Shared lot')],
        'kaffe.brew.mine.v1': [recipe('u1', 'Shared recipe')],
      })
    const a = await device(browser, info, { storage: seed('A') })
    const b = await device(browser, info, { storage: seed('B') })
    const edit = async (p, who) => {
      await renameCoffee(p, 'Shared coffee', `Coffee by ${who}`)
      await renamePlan(p, 'Shared plan', `Plan by ${who}`)
      await renameLot(p, `Lot by ${who}`)
      await renameRecipe(p, 'Shared recipe', `Recipe by ${who}`)
    }
    await edit(a, 'A') // first
    await edit(b, 'B') // later
    await show(a, 'brew')
    await show(b, 'brew')
    const names = async (p) => {
      const all = await everything(p)
      return [byId(all['kaffe.coffees.v1'], 'c1').name, byId(all['kaffe.library.v1'], 'p1').curveName, byId(all['kaffe.green.v1'], 'g1').name, byId(all['kaffe.brew.mine.v1'], 'u1').name]
    }
    const old = async (p) => {
      const all = await everything(p)
      return [byId(all['kaffe.coffees.v1'], 'old-c').name, byId(all['kaffe.library.v1'], 'old-p').curveName]
    }
    const byB = ['Coffee by B', 'Plan by B', 'Lot by B', 'Recipe by B']
    const fromA = await send(a)
    const fromB = await send(b)

    const stale = await mergeInto(b, fromA) // the older edit arrives: nothing in it is newer
    await expect(stale.getByRole('status')).toContainText('Already up to date')
    await b.reload()
    expect(await names(b), 'B keeps its later edits').toEqual(byB)
    expect(await old(b)).toEqual(['Old coffee of B', 'Old plan of B'])

    await merge(a, fromB) // the later edit arrives
    expect(await names(a), 'A takes the later edits').toEqual(byB)
    expect(await old(a)).toEqual(['Old coffee of A', 'Old plan of A'])
    const mine = await myCoffees(a)
    await expect(mine.getByText('Coffee by B', { exact: true })).toBeVisible()
  })

  test('S6: a merge deletes nothing and leaves settings, theme and colours; a failed merge changes nothing', async ({ browser }, info) => {
    test.setTimeout(150_000)
    const a = await device(browser, info, { storage: { ...asStorage(everyKind('a', 2)), 'kaffe.timer.sound': 'off', 'kaffe.grinder': 'comandante' } })
    const b = await device(browser, info, { storage: asStorage(everyKind('b', 5)) })
    await putChats(a, [chat('chat-a', 'Chat a')])
    await putChats(b, [chat('chat-b', 'Chat b')])
    // Each device picks its own look, by tapping.
    for (const [p, theme, colour] of [[a, 'Light', 'green'], [b, 'Dark', 'cherry']]) {
      await openMenu(p)
      await p.getByRole('button', { name: theme, exact: true }).or(p.getByRole('tab', { name: theme, exact: true })).or(p.getByRole('radio', { name: theme, exact: true })).first().click()
      await p.locator(`button[data-colour="${colour}"]`).click()
      await p.reload()
    }
    const file = await send(a)

    const look = () => b.evaluate(() => [document.documentElement.outerHTML.match(/<html[^>]*>/)[0], getComputedStyle(document.body).backgroundColor])
    const preferences = async () => Object.fromEntries(Object.entries((await snapshot(b)).storage).filter(([k]) => !(k in LISTS)))
    const lookBefore = await look()
    const prefsBefore = await preferences()
    expect(prefsBefore['kaffe.theme']).toBeTruthy()
    expect(prefsBefore['kaffe.colours']).toBeTruthy()
    const dataBefore = await everything(b)

    // Storage refuses the green lots, after other lists were already written.
    const untouched = await snapshot(b)
    await b.evaluate(() => {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) {
        if (k === 'kaffe.green.v1' && v.includes('"g-a"')) throw new DOMException('full', 'QuotaExceededError')
        return set.call(this, k, v)
      }
    })
    const full = await openBackup(b)
    await pick(full, file)
    await full.getByRole('button', { name: 'Merge', exact: true }).click()
    await expect(full.getByRole('alert')).toContainText('Couldn’t merge')
    expect(await snapshot(b), 'after a merge that ran out of room').toEqual(untouched)
    await b.reload()

    // Files that are not a backup.
    for (const bad of [
      { name: 'cut.txt', text: file.text.slice(0, file.text.length / 2) },
      { name: 'other.json', text: '{"kind":"something.else","data":{}}' },
      { name: 'newer.txt', text: JSON.stringify({ ...JSON.parse(file.text), version: 99 }) },
      { name: 'huge.txt', text: JSON.stringify({ ...JSON.parse(file.text), pad: 'x'.repeat(6 * 1024 * 1024) }) },
    ]) {
      const dialog = await openBackup(b)
      await pick(dialog, bad)
      await expect(dialog.getByRole('alert'), bad.name).toBeVisible()
      await expect(dialog.getByRole('button', { name: 'Merge', exact: true })).toHaveCount(0)
      await close(dialog)
    }
    expect(await snapshot(b), 'after four refused files').toEqual(untouched)

    await merge(b, file)
    const dataAfter = await everything(b)
    for (const [key, items] of Object.entries(dataBefore)) {
      for (const item of items) {
        const id = (x) => (LISTS[key] || ['id']).map((f) => x[f]).join('|')
        const now = dataAfter[key].find((x) => id(x) === id(item))
        expect(now, `${key} ${id(item)} is still there`).toBeTruthy()
        if (id(item) !== 'p-both') expect(now).toEqual(item)
      }
    }
    expect(byId(dataAfter['kaffe.library.v1'], 'p-both').roasts.map((r) => r.id)).toContain('r-both-b')
    expect(await preferences()).toEqual(prefsBefore)
    expect(await look()).toEqual(lookBefore)
  })

  test('S7: the AI key is not in the file; English and Spanish say where it goes and that deletions do not travel', async ({ browser }, info) => {
    test.setTimeout(90_000)
    const key = JSON.stringify({ key: AI_KEY, baseUrl: 'https://api.openai.com/v1', model: 'made-up' })
    for (const words of [
      { locale: 'en', menu: T.menu, title: T.backup, send: T.send, close: 'Close', only: T.onlyWhereEn, noDelete: T.noDeleteEn },
      { locale: 'es', menu: 'Menú', title: /Respaldo y restauración/, send: /^Enviar a otro dispositivo/, close: 'Cerrar', only: T.onlyWhereEs, noDelete: T.noDeleteEs },
    ]) {
      const a = await device(browser, info, { locale: words.locale, storage: { ...asStorage(everyKind('a', 2)), 'kaffe.ai.byok.v1': key } })
      const dialog = await openBackup(a, words.menu, words.title)
      await expect(dialog).toContainText(words.only)
      await dialog.getByRole('button', { name: words.send }).click()
      await expect(dialog).toContainText(words.noDelete)
      const file = await a.evaluate(() => window.__share.files.at(-1))
      expect(file.text).toContain('"c-a"')
      expect(file.text).not.toContain(AI_KEY)
      expect(file.text).not.toContain('byok')
      await close(dialog, words.close)
      const other = await openBackup(a, words.menu, words.title)
      await pick(other, file)
      await expect(other).toContainText(words.noDelete)
      const [download] = await (async () => {
        await close(other, words.close)
        const again = await openBackup(a, words.menu, words.title)
        return Promise.all([a.waitForEvent('download'), again.getByRole('button', { name: /^(Download backup|Descargar)/ }).click()])
      })()
      expect(fs.readFileSync(await download.path(), 'utf8')).not.toContain(AI_KEY)
    }
  })

  // Found by the second review (t_c92bba20). Red on 25e9bb6 until the fix cards land.
  test('S3/S6: after a merge, Close instead of Reload and one more edit erases nothing (t_8ed772be)', async ({ browser }, info) => {
    test.setTimeout(90_000)
    const a = await device(browser, info, { storage: asStorage({ 'kaffe.coffees.v1': [coffee('c-a', 'Coffee a')] }) })
    const b = await device(browser, info, { storage: asStorage({ 'kaffe.coffees.v1': [coffee('c-b', 'Coffee b')] }) })
    const dialog = await mergeInto(a, await send(b))
    await expect(dialog.getByRole('status')).toContainText('Merged')
    await close(dialog)
    // No reload from here on: the person just carries on.
    await visible(a.getByRole('button', { name: /^My coffees/ }).or(a.getByTestId('tile-coffee'))).click()
    const mine = a.getByRole('dialog').filter({ has: a.getByRole('heading', { name: 'My coffees', exact: true }) })
    if (!(await mine.count())) await visible(a.getByRole('button', { name: /^My coffees/ })).click()
    await mine.getByRole('button', { name: /^Coffee a/ }).first().click()
    await mine.getByRole('button', { name: 'Archive', exact: true }).click()
    await expect(mine.getByRole('button', { name: /Archived \(1\)/ })).toBeVisible()
    expect(ids(await everything(a))['kaffe.coffees.v1']).toEqual(['c-a', 'c-b'])
  })

  for (const how of ['Escape', 'outside']) {
    test(`S3/S6: ${how} while a merge is still writing loses nothing (t_658bac71)`, async ({ browser }, info) => {
      test.setTimeout(90_000)
      const a = await device(browser, info, { storage: asStorage({ 'kaffe.coffees.v1': [coffee('c-a', 'Coffee a')] }) })
      const b = await device(browser, info, { storage: asStorage({ 'kaffe.coffees.v1': [coffee('c-b', 'Coffee b')] }) })
      await putChats(b, [chat('chat-b', 'Chat b')])
      const file = await send(b)
      const dialog = await openBackup(a)
      await pick(dialog, file)
      const mergeButton = dialog.getByRole('button', { name: 'Merge', exact: true })
      await expect(mergeButton).toBeVisible()
      // Hold the chat store: an open write transaction makes the merge wait for it, after its lists are stored.
      await a.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const req = indexedDB.open('kaffe')
            req.onerror = () => reject(req.error)
            req.onsuccess = () => {
              const store = req.result.transaction('coachChats', 'readwrite').objectStore('coachChats')
              window.__hold = true
              const spin = () => {
                if (window.__hold) store.count().onsuccess = spin
                else req.result.close()
              }
              spin()
              resolve()
            }
          }),
      )
      await mergeButton.click()
      // localStorage only: reading the chats would wait behind the hold.
      await expect.poll(() => a.evaluate(() => JSON.parse(localStorage.getItem('kaffe.coffees.v1')).map((c) => c.id).sort())).toEqual(['c-a', 'c-b'])
      if (how === 'Escape') await a.keyboard.press('Escape')
      else await a.mouse.click(5, 5)
      await expect(dialog, 'no way out while writing').toBeVisible()
      await a.evaluate(() => (window.__hold = false))
      await expect(dialog.getByRole('status')).toContainText('Merged')
      await Promise.all([a.waitForEvent('load'), how === 'Escape' ? a.keyboard.press('Escape') : a.mouse.click(5, 5)])
      await visible(a.getByRole('button', { name: /^My coffees/ }).or(a.getByTestId('tile-coffee'))).click()
      const mine = a.getByRole('dialog').filter({ has: a.getByRole('heading', { name: 'My coffees', exact: true }) })
      if (!(await mine.count())) await visible(a.getByRole('button', { name: /^My coffees/ })).click()
      await mine.getByRole('button', { name: /^Coffee a/ }).first().click()
      await mine.getByRole('button', { name: 'Archive', exact: true }).click()
      await expect(mine.getByRole('button', { name: /Archived \(1\)/ })).toBeVisible()
      expect(ids(await everything(a))['kaffe.coffees.v1']).toEqual(['c-a', 'c-b'])
      expect((await chatStore(a, [])).map((c) => c.id)).toEqual(['chat-b'])
    })
  }

  test('S3/S5: a taste added on B to a brew both have reaches A (t_658bac71)', async ({ browser }, info) => {
    const brew = { at: day(3), lot: 'coffee:c1', method: 'v60', recipe: 'Brew', doseG: 15, waterG: 250, ratio: 16.7, grind: 'medium' }
    const taste = { balance: 'balanced', strength: 'right' }
    const a = await device(browser, info, { storage: asStorage({ 'kaffe.journal.v1': [brew] }) })
    const b = await device(browser, info, { storage: asStorage({ 'kaffe.journal.v1': [{ ...brew, taste }] }) })
    await mergeInto(a, await send(b))
    expect((await everything(a))['kaffe.journal.v1'][0].taste).toEqual(taste)
  })

  if (!factory) return

  test('S8 and S2: data saved by 1.8.2 opens unchanged after the update, and a 1.8.2 backup restores', async ({ browser }, info) => {
    test.setTimeout(150_000)
    site.dir = oldDist
    const seeded = everyKind('a', 2)
    for (const key of ['kaffe.coffees.v1', 'kaffe.green.v1', 'kaffe.library.v1']) delete seeded[key]
    const a = await device(browser, info, { storage: asStorage(seeded) })
    await openMenu(a)
    await expect(a.getByText('1.8.2')).toBeVisible()
    await a.keyboard.press('Escape')
    const first = await openBackup(a)
    await Promise.all([a.waitForEvent('download'), first.getByRole('button', { name: 'Download backup' }).click()])
    await close(first)
    await chatStore(a, [chat('chat-a', 'Chat a')])

    // Saved by 1.8.2 itself, by tapping: a coffee, a green lot and a roast plan.
    const mine = await myCoffees(a)
    await mine.getByRole('button', { name: '+ New coffee' }).click()
    // Save appears once the bag says something about the coffee: pick a process.
    await a.getByRole('dialog').locator('select').filter({ has: a.locator('option[value=natural]') }).selectOption('natural')
    const save = a.getByRole('dialog').getByTestId('save-coffee')
    await save.getByRole('textbox', { name: 'Name' }).fill('Saved in 1.8.2')
    await save.getByRole('button', { name: 'Save to My coffees' }).click()
    await expect.poll(() => a.evaluate(() => localStorage.getItem('kaffe.coffees.v1'))).toContain('Saved in 1.8.2')
    await greenLots(a)
    await named(a, 'Add lot').click()
    await visible(a.getByRole('textbox', { name: 'Lot name' })).fill('Lot from 1.8.2')
    await named(a, 'Save').click()
    const size = a.viewportSize()
    await a.setViewportSize({ width: 1440, height: 900 })
    await show(a, 'roast')
    await visible(a.getByRole('button', { name: 'Save to library' })).click()
    await a.setViewportSize(size)
    await a.reload()

    const stored = await snapshot(a)
    const before = await everything(a)
    for (const key of ['kaffe.coffees.v1', 'kaffe.green.v1', 'kaffe.library.v1']) expect(before[key], key).toHaveLength(1)
    const old = await openBackup(a)
    const [download] = await Promise.all([a.waitForEvent('download'), old.getByRole('button', { name: 'Download backup' }).click()])
    const oldFile = { name: download.suggestedFilename(), text: fs.readFileSync(await download.path(), 'utf8') }
    await close(old)

    site.dir = newDist // the update
    for (let i = 0; i < 2; i++) {
      await a.reload()
      await openMenu(a)
      await expect(a.getByText('1.9.0')).toBeVisible()
      await a.keyboard.press('Escape')
      expect(await snapshot(a), 'stored data after the update').toEqual(stored)
    }
    const coffees = await myCoffees(a)
    await expect(coffees.getByText('Saved in 1.8.2', { exact: true })).toBeVisible()
    await greenLots(a)
    await expect(visible(a.getByText('Lot from 1.8.2', { exact: true }))).toBeVisible()
    await openLibrary(a)
    await expect(visible(a.getByTestId('library-row'))).toBeVisible()

    const b = await device(browser, info)
    await putChats(b, [])
    await merge(b, oldFile)
    expect(ids(await everything(b))).toEqual(ids(before))
  })
}
