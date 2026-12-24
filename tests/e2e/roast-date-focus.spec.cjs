// The Roast date chip wears the focus ring for its see-through date input (t_44caf583). Runs on the real built app.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const { spawn, execFileSync } = require('node:child_process')
const net = require('node:net')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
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
  if (base) return
  test.setTimeout(180_000)
  execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore' })
  const port = await freePort()
  server = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
  base = `http://127.0.0.1:${port}`
  await expect.poll(() => fetch(base).then((r) => r.ok, () => false), { timeout: 30_000 }).toBe(true)
})
test.afterAll(() => server?.kill())

// The chip (the input's label): its outline, and the style's focus colour as the browser computes it.
const ring = (input) =>
  input.evaluate((el) => {
    const probe = document.body.appendChild(document.createElement('i'))
    probe.style.color = 'var(--focus)'
    const focus = getComputedStyle(probe).color
    probe.remove()
    const s = getComputedStyle(el.parentElement)
    return { style: s.outlineStyle, width: s.outlineWidth, offset: s.outlineOffset, focusColour: s.outlineColor === focus }
  })
const RING = { style: 'solid', width: '2px', offset: '-2px', focusColour: true }

async function open(page, style, scheme) {
  await page.emulateMedia({ colorScheme: scheme })
  await page.addInitScript((c) => {
    localStorage.setItem('kaffe.mode', 'brew')
    localStorage.setItem('kaffe.locale', 'en')
    localStorage.setItem('kaffe.welcomed', '1')
    localStorage.setItem('kaffe.colours', c)
  }, style)
  await page.goto(`${base}/`)
  // Wide screens show the compact chip on the Coffee card; narrower ones the full one in the Coffee sheet.
  if (page.viewportSize().width < 1024) await page.getByTestId('tile-coffee').click()
  const input = page.getByLabel('Roast date').filter({ visible: true })
  await expect(input).toHaveCount(1)
  return input
}

async function tabTo(page, input) {
  const focused = () => input.evaluate((el) => el === document.activeElement)
  for (let i = 0; i < 80 && !(await focused()); i++) await page.keyboard.press('Tab')
  expect(await focused()).toBe(true)
}

for (const style of ['latte', 'cherry', 'green'])
  for (const scheme of ['light', 'dark'])
    test(`Tab to Roast date shows the ring: ${style} ${scheme}`, async ({ page }, info) => {
      const input = await open(page, style, scheme)
      await tabTo(page, input)
      await info.attach('focused', { body: await input.locator('..').screenshot(), contentType: 'image/png' })
      // Month, day, year and the calendar button are each a Tab stop inside the field: the ring stays on all.
      const focused = () => input.evaluate((el) => el === document.activeElement)
      let stops = 0
      for (; stops < 6 && (await focused()); stops++) {
        expect(await ring(input)).toEqual(RING)
        await page.keyboard.press('Tab')
      }
      expect(await focused()).toBe(false)
      expect((await ring(input)).style).toBe('none')
      // Backwards too: the first stop from behind is the calendar button.
      await page.keyboard.press('Shift+Tab')
      await expect(input).toBeFocused()
      expect(await ring(input)).toEqual(RING)
      for (let i = 0; i < stops; i++) await page.keyboard.press('Shift+Tab')
      await expect.poll(async () => (await ring(input)).style).toBe('none')
    })

test('a mouse click or tap leaves no ring on Roast date', async ({ page }) => {
  const input = await open(page, 'latte', 'light')
  await input.click()
  await expect(input).toBeFocused()
  expect((await ring(input)).style).toBe('none')
  // The first key press brings it back.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(input).toBeFocused()
  expect(await ring(input)).toEqual(RING)
})

// The other date fields are not see-through: they keep their own ring and their label gets none (t_82596fcc).
async function openRoast(page) {
  await page.addInitScript(() => {
    localStorage.setItem('kaffe.mode', 'roast')
    localStorage.setItem('kaffe.locale', 'en')
    localStorage.setItem('kaffe.welcomed', '1')
  })
  await page.goto(`${base}/`)
}
const openLibrary = async (page) => {
  await page.getByTestId('mode-bar').getByRole('tab', { name: 'Library' }).click()
  return page.getByTestId(page.viewportSize().width >= 1024 ? 'library-layer' : 'library-sheet')
}

async function onlyOwnRing(page, input) {
  const outlines = () => input.evaluate((el) => [getComputedStyle(el).outlineStyle, getComputedStyle(el.parentElement).outlineStyle])
  await input.click()
  await expect(input).toBeFocused()
  expect((await outlines())[1]).toBe('none')
  // Keyboard: walk back out of the field (month, day and year are separate stops), then Tab in again.
  const focused = () => input.evaluate((el) => el === document.activeElement)
  for (let i = 0; i < 6 && (await focused()); i++) await page.keyboard.press('Shift+Tab')
  expect(await focused()).toBe(false)
  await page.keyboard.press('Tab')
  await expect(input).toBeFocused()
  expect(await outlines()).toEqual(['solid', 'none'])
}

test('Green lots "Purchased" shows only its own ring', async ({ page }) => {
  await openRoast(page)
  const panel = await openLibrary(page)
  await panel.getByRole('tab', { name: 'Green lots' }).or(panel.getByRole('button', { name: 'Green lots' })).first().click()
  await panel.getByRole('button', { name: 'Add lot' }).click()
  await onlyOwnRing(page, panel.getByLabel('Purchased'))
})

test('Library "Roasted" shows only its own ring', async ({ page }) => {
  await openRoast(page)
  // Save the default plan as a roast, on a wide screen, then go back to the real size.
  const size = page.viewportSize()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Save to library' }).first().click()
  await page.setViewportSize(size)
  await page.reload()
  const panel = await openLibrary(page)
  await panel.getByTestId('library-row').first().getByRole('button', { name: /^Details:/ }).click()
  await onlyOwnRing(page, panel.getByTestId('library-detail').getByLabel('Roasted'))
})
