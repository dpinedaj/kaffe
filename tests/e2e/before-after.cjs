/**
 * QA comparison (not part of factory-e2e): the same screens on the app before the restyle and after it. Every visible
 * element must keep its tag, words, label and box. Allowed: the new "Colours" row (taken out before measuring) and the
 * logo, now drawn inline (compared by its box only).
 *
 *   git worktree add --detach /tmp/before 4f54458, build and preview both, then
 *   NODE_PATH=<factory>/tools/browser/node_modules BEFORE_URL=... AFTER_URL=... node tests/e2e/before-after.cjs
 */
const { chromium, devices } = require(`${process.env.NODE_PATH}/@playwright/test`)

const SIZES = { desktop: devices['Desktop Chrome'], tablet: { ...devices['iPad Pro 11'], defaultBrowserType: 'chromium' }, phone: devices['Pixel 7'] }
const visible = (l) => l.filter({ visible: true }).first()
const button = (page, name) => visible(page.getByRole('button', { name }))
const tab = (page, name) => visible(page.getByTestId('mode-bar').getByRole('tab', { name }))
const menu = (page) => button(page, /^Menu$/).click()
const item = async (page, name) => {
  await menu(page)
  await page.getByRole('menuitem', { name }).click()
}
const wide = (page) => page.viewportSize().width >= 1024
const planSheet = (link, tile) => (page) => (wide(page) ? button(page, link).click() : page.getByTestId(`roast-tile-${tile}`).click())

const SCREENS = [
  ['welcome', 'brew', (p) => item(p, /Show welcome screen/)],
  ['brew', 'brew', async () => {}],
  ['brew-menu', 'brew', menu],
  ['brew-coffee', 'brew', (p) => (wide(p) ? button(p, /^All details/).click() : p.getByTestId('tile-coffee').click())],
  ['brew-timer', 'brew', (p) => button(p, /Start/).click()],
  ['kitchen-setup', 'brew', (p) => item(p, /Kitchen setup/)],
  ['backup', 'brew', (p) => item(p, /Back up or restore/)],
  ['science', 'brew', (p) => button(p, /^How Kaffe works$/).click()],
  ['coach', 'brew', (p) => button(p, /^Ask Luci$/).click()],
  ['plan', 'roast', async () => {}],
  ['plan-menu', 'roast', menu],
  ['plan-flavor', 'roast', planSheet(/^Weights and strategy/, 'flavor')],
  ['plan-zones', 'roast', planSheet(/^Edit zones/, 'zones')],
  ['plan-result', 'roast', planSheet(/^Full result/, 'result')],
  ['live', 'roast', (p) => tab(p, /Live/).click()],
  ['review', 'roast', (p) => tab(p, /Review/).click()],
  ['review-loaded', 'roast', async (p) => {
    await tab(p, /Review/).click()
    await button(p, 'Example profiles').click()
  }],
  ['library', 'roast', async (p) => {
    await button(p, 'Save to library').click()
    if (!wide(p)) await p.getByTestId('library-sheet').getByRole('button', { name: 'Close' }).click()
    await tab(p, /Library/).click()
  }],
]

async function read(browser, url, size, scheme, mode, open) {
  const context = await browser.newContext({ ...SIZES[size], colorScheme: scheme, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await context.newPage()
  // The web font arrives at different moments and changes text widths by a few px: both sides use the fallback font.
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort())
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00'))
  await page.addInitScript((mode) => {
    Math.random = () => 0.5
    for (const [k, v] of [['kaffe.mode', mode], ['kaffe.locale', 'en'], ['kaffe.welcomed', '1'], ['kaffe.luci.hidden', '1']]) localStorage.setItem(k, v)
  }, mode)
  await page.goto(url)
  await page.waitForLoadState('networkidle')
  await open(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
  const found = await page.evaluate(() => {
    document.querySelector('[aria-labelledby="colours-label"]')?.parentElement.remove()
    const out = []
    for (const el of document.body.querySelectorAll('*')) {
      const logo = el.matches('[data-testid="logo"], img[src*="icon.svg"]')
      if (!logo && el.closest('[data-testid="logo"]')) continue
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()
      const box = [r.x, r.y, r.width, r.height].map(Math.round).join(',')
      if (logo) out.push(`logo @${box}`)
      else out.push(`${el.tagName.toLowerCase()} ${el.getAttribute('role') ?? ''} "${text}" [${el.getAttribute('aria-label') ?? ''}] @${box}`)
    }
    return out
  })
  await context.close()
  return { found, errors }
}

// Same words and label, and every side of the box within 1 px (text rounds differently from run to run).
const same = (a, b) => {
  const [wa, na] = a.split(' @')
  const [wb, nb] = b.split(' @')
  const other = nb.split(',').map(Number)
  return wa === wb && na.split(',').every((n, i) => Math.abs(n - other[i]) <= 1)
}
const minus = (a, b) => {
  const left = [...b]
  return a.filter((x) => {
    const i = left.findIndex((y) => same(x, y))
    if (i >= 0) left.splice(i, 1)
    return i < 0
  })
}

;(async () => {
  const browser = await chromium.launch()
  let compared = 0
  let elements = 0
  let different = 0
  for (const size of Object.keys(SIZES))
    for (const scheme of ['light', 'dark'])
      for (const [name, mode, open] of SCREENS.filter((s) => !process.env.ONLY || s[0] === process.env.ONLY)) {
        const id = `${size} ${scheme} ${name}`
        try {
          const before = await read(browser, process.env.BEFORE_URL, size, scheme, mode, open)
          const after = await read(browser, process.env.AFTER_URL, size, scheme, mode, open)
          const gone = minus(before.found, after.found)
          const added = minus(after.found, before.found)
          compared++
          elements += after.found.length
          if (gone.length || added.length || after.errors.length) {
            different++
            console.log(`DIFF ${id}: ${gone.length} before-only, ${added.length} after-only ${after.errors.join(';')}`)
            for (const g of gone.slice(0, 6)) console.log(`   - ${g}`)
            for (const a of added.slice(0, 6)) console.log(`   + ${a}`)
          }
        } catch (e) {
          different++
          console.log(`ERROR ${id}: ${e.message.split('\n')[0]}`)
        }
      }
  console.log(`${compared} screens compared, ${elements} elements, ${different} with a difference`)
  await browser.close()
  process.exit(different ? 1 : 0)
})()
