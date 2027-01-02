// A Luci chat used in two tabs keeps every message and a deleted chat stays deleted, on the real built app
//. QA_BASE_URL=<address of an older build> shows these going red.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { appURL } = require('./run-build.cjs')

const SHOTS = path.resolve(__dirname, '../../qa-artifacts/chat-tabs')
const AI = 'https://ai.invalid/v1'
let base

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  base = await appURL()
})

const visible = (l) => l.filter({ visible: true }).first()
const button = (p, name) => visible(p.getByRole('button', { name, exact: typeof name === 'string' }))
const chat = (id) => ({ id, area: 'brew', title: id, createdAt: 1, updatedAt: 2, attachments: [], messages: [{ role: 'user', content: `hello ${id}`, at: 1 }] })

/** Add and remove chats, then return every stored chat that has messages as "id: message|message". */
const chats = (p, put = [], remove = []) =>
  p.evaluate(
    ([items, gone]) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('kaffe', 1)
        req.onupgradeneeded = () => req.result.createObjectStore('coachChats', { keyPath: 'id' })
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const tx = req.result.transaction('coachChats', 'readwrite')
          const store = tx.objectStore('coachChats')
          for (const c of items) store.put(c)
          for (const id of gone) store.delete(id)
          const all = store.getAll()
          tx.oncomplete = () => (req.result.close(), resolve(all.result.filter((c) => c.messages.length).map((c) => `${c.id}: ${c.messages.map((m) => m.content).join('|')}`).sort()))
        }
      }),
    [put, remove],
  )

const errors = []
/** Two tabs of one new device, each at the project's size, upright or turned on its side. */
async function twoTabs(browser, info, sideways, { seed = [chat('xx')], storage = {}, init } = {}) {
  const u = info.project.use
  const { width, height } = u.viewport
  const ctx = await browser.newContext({ viewport: sideways ? { width: height, height: width } : u.viewport, userAgent: u.userAgent, deviceScaleFactor: u.deviceScaleFactor, isMobile: u.isMobile, hasTouch: u.hasTouch, serviceWorkers: 'block' })
  if (init) await ctx.addInitScript(init)
  const tab = async () => {
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(base)
    return p
  }
  const a = await tab()
  await a.evaluate((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
  }, { 'kaffe.mode': 'brew', 'kaffe.locale': 'en', 'kaffe.welcomed': '1', ...storage })
  if (seed.length) await chats(a, seed)
  await a.reload()
  return [a, await tab(), ctx]
}

async function openCoach(p, name) {
  await button(p, 'Ask Luci').click()
  await expect(button(p, /^Chats \(/)).toHaveText(/\([1-9]/)
  if (name) {
    await button(p, /^Chats \(/).click()
    await button(p, name).click()
    await expect(p.getByText(`hello ${name}`)).toBeVisible()
  }
}
async function paste(p, text) {
  const box = () => visible(p.getByRole('textbox', { name: "Paste the agent's reply here" }))
  if (!(await box().count())) await button(p, 'AI connection').click()
  await box().fill(text)
  await button(p, 'Apply reply').click()
  // The menu stays open over the thread: Escape closes the menu only.
  if (await p.locator('[aria-label="AI connection"][aria-expanded="true"]').count()) await p.keyboard.press('Escape')
}
async function saidGone(p, ...texts) {
  const alert = p.getByRole('alert').filter({ hasText: 'deleted or replaced in another tab' })
  await expect(alert).toBeVisible()
  const kept = alert.getByRole('textbox', { name: 'Text that was not saved' })
  for (const t of texts) await expect(kept).toHaveValue(new RegExp(t))
  await kept.scrollIntoViewIfNeeded()
  await expect(kept).toBeInViewport()
}

test.beforeEach(({}, info) => test.skip(info.title.startsWith('sideways') && info.project.name === 'desktop', 'a computer has no sideways'))
test.afterEach(() => expect(errors.splice(0), 'errors thrown by the app').toEqual([]))

for (const sideways of [false, true]) {
  const way = sideways ? 'sideways' : 'upright'
  const shot = (p, info, n) => p.screenshot({ path: path.join(SHOTS, `${info.project.name}-${way}-${n}.png`) })

  test(`${way}: a message added in each tab is kept`, async ({ browser }, info) => {
    const [a, b, ctx] = await twoTabs(browser, info, sideways)
    await openCoach(a, 'xx')
    await openCoach(b, 'xx')
    await paste(a, 'from tab one')
    await expect.poll(() => chats(a)).toEqual(['xx: hello xx|from tab one'])
    await paste(b, 'from tab two')
    await expect.poll(() => chats(a)).toEqual(['xx: hello xx|from tab one|from tab two'])
    await expect(b.getByText('from tab one')).toBeVisible()
    await ctx.close()
  })

  test(`${way}: closing the coach keeps an empty chat the other tab wrote in`, async ({ browser }, info) => {
    const [a, b, ctx] = await twoTabs(browser, info, sideways, { seed: [] })
    await openCoach(a)
    await openCoach(b)
    await button(b, /^Chats \(/).click()
    await b.getByRole('button', { name: 'Untitled chat' }).last().click() // the older empty chat: the one tab 1 has open
    await paste(b, 'written in tab two')
    await expect.poll(async () => (await chats(b)).length).toBe(1)
    await a.keyboard.press('Escape')
    await expect(a.getByRole('dialog')).toHaveCount(0)
    await a.waitForTimeout(300)
    expect((await chats(a)).join()).toContain('written in tab two')
    await ctx.close()
  })

  test(`${way}: a chat deleted in tab 1 stays deleted and tab 2 keeps the pasted text`, async ({ browser }, info) => {
    const [a, b, ctx] = await twoTabs(browser, info, sideways)
    await openCoach(b, 'xx')
    await chats(a, [], ['xx'])
    await paste(b, 'later reply')
    await saidGone(b, 'later reply')
    await shot(b, info, 'deleted')
    expect(await chats(a)).toEqual([])
    await button(b, 'Dismiss').click()
    await expect(b.getByRole('textbox', { name: 'Text that was not saved' })).toHaveCount(0)
    await ctx.close()
  })

  test(`${way}: a chat removed by Replace everything in tab 1 does not come back`, async ({ browser }, info) => {
    const [a, b, ctx] = await twoTabs(browser, info, sideways)
    await openCoach(b, 'xx')
    await button(a, 'Menu').click()
    await a.getByRole('menuitem', { name: 'Back up or restore' }).click()
    const d = a.getByRole('dialog', { name: 'Back up or restore' })
    const file = { kind: 'kaffe.backup', version: 1, exportedAt: '2026-12-01T10:00:00.000Z', data: {}, idb: { coachChats: [chat('from-file')] } }
    await d.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
    a.once('dialog', (x) => void x.accept())
    await d.getByRole('button', { name: 'Replace everything' }).click()
    await expect(d.getByText('Restored. Reload to see it.')).toBeVisible()
    await paste(b, 'later reply')
    await saidGone(b, 'later reply')
    expect(await chats(a)).toEqual(['from-file: hello from-file'])
    await ctx.close()
  })

  test(`${way}: a reply that arrives after the chat was deleted is shown, not saved`, async ({ browser }, info) => {
    const [a, b, ctx] = await twoTabs(browser, info, sideways, { storage: { 'kaffe.ai.byok.v1': { provider: 'openai-compatible', model: 'm', apiKey: '', baseUrl: AI } } })
    let answer
    const held = new Promise((r) => (answer = r))
    let asked = false
    await ctx.route(`${AI}/**`, async (route) => {
      asked = true
      await held
      await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { choices: [{ message: { content: 'the late answer' } }] } })
    })
    await openCoach(b, 'xx')
    await b.getByRole('textbox', { name: 'Your question' }).fill('my question')
    await b.getByRole('textbox', { name: 'Your question' }).press('Enter')
    await expect.poll(() => asked).toBe(true)
    await chats(a, [], ['xx'])
    answer()
    await saidGone(b, 'my question', 'the late answer')
    await shot(b, info, 'late-reply')
    expect(await chats(a)).toEqual([])
    await ctx.close()
  })

  test(`${way}: Delete all deletes the chats it counted, not one saved during the question`, async ({ browser }, info) => {
    const [a, b, ctx] = await twoTabs(browser, info, sideways, { seed: [chat('xx'), chat('yy')] })
    await openCoach(a)
    await button(a, /^Chats \(/).click()
    // The question blocks tab 1, so tab 2 saves while it is open.
    let asked = ''
    a.once('dialog', async (x) => {
      asked = x.message()
      await chats(b, [chat('born')])
      await x.accept()
    })
    await button(a, 'Delete all chats').click()
    await expect.poll(() => chats(b)).toEqual(['born: hello born'])
    expect(asked).toContain('Delete all 3 chats')
    await ctx.close()
  })

  test(`${way}: without IndexedDB a chat stays in memory`, async ({ browser }, info) => {
    const [a, , ctx] = await twoTabs(browser, info, sideways, { seed: [], init: () => Object.defineProperty(window, 'indexedDB', { value: undefined }) })
    await openCoach(a)
    await paste(a, 'first in memory')
    await paste(a, 'second in memory')
    await expect(a.getByText('first in memory').last()).toBeVisible()
    await expect(a.getByText('second in memory').last()).toBeVisible()
    await shot(a, info, 'memory')
    await ctx.close()
  })
}
