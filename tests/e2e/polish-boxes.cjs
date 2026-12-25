// Are the boxes where they were before the small polish build? (t_ca6ad188)
//   node tests/e2e/polish-boxes.cjs <before url> <after url>
const { chromium } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const [BEFORE, AFTER] = process.argv.slice(2)
const W = {
  en: { menu: 'Menu', full: 'Full result', kitchen: 'Kitchen setup', info: 'More info' },
  es: { menu: 'Menú', full: 'Resultado completo', kitchen: 'Configurar la cocina', info: 'Más información' },
}
const SIZES = [[1280, 720], [834, 1194], [412, 915]]
const shown = (l) => l.filter({ visible: true })
const SCREENS = {
  'roast result': { mode: 'roast', async go(p, w, width) {
    if (width < 1024) await p.getByTestId('roast-tile-result').click()
    else await shown(p.getByRole('button', { name: w.full, exact: true })).click()
  } },
  'brew altitude': { async go(p, w) {
    await shown(p.getByRole('button', { name: w.menu, exact: true })).click()
    await p.getByRole('menuitem', { name: new RegExp(`^${w.kitchen}`) }).click()
    await p.getByRole('dialog', { name: w.kitchen }).getByRole('button', { name: w.info }).first().click()
  } },
  'brew recipe sources': { learning: true, async go() {} },
  menu: { async go(p, w) { await shown(p.getByRole('button', { name: w.menu, exact: true })).click() } },
  welcome: { welcome: true, async go() {} },
}

async function boxes(browser, url, [width, height], locale, s) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: 'light', serviceWorkers: 'block', reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.addInitScript(([mode, l, learning, welcome]) => {
    localStorage.setItem('kaffe.mode', mode)
    localStorage.setItem('kaffe.locale', l)
    if (!welcome) localStorage.setItem('kaffe.welcomed', '1')
    if (learning) localStorage.setItem('kaffe.learning', '1')
  }, [s.mode ?? 'brew', locale, !!s.learning, !!s.welcome])
  await page.goto(url, { waitUntil: 'networkidle' })
  await s.go(page, W[locale], width)
  await page.waitForTimeout(1200) // sheets and popovers finish opening
  const out = await page.evaluate(() =>
    Array.from(document.body.querySelectorAll('*'))
      .filter((e) => !e.closest('script, style'))
      .map((e) => {
        const r = e.getBoundingClientRect()
        const text = Array.from(e.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ')
        return { id: `${e.tagName} ${text.slice(0, 30)}`, box: [r.x, r.y, r.width, r.height] }
      }),
  )
  await context.close()
  return out
}

;(async () => {
  const browser = await chromium.launch()
  let bad = 0
  let total = 0
  for (const size of SIZES)
    for (const locale of ['en', 'es'])
      for (const [name, s] of Object.entries(SCREENS)) {
        const [a, b] = [await boxes(browser, BEFORE, size, locale, s), await boxes(browser, AFTER, size, locale, s)]
        const diffs = []
        if (a.length !== b.length) diffs.push(`${a.length} elements before, ${b.length} after`)
        else a.forEach((e, i) => {
          if (e.id !== b[i].id || e.box.some((v, k) => Math.abs(v - b[i].box[k]) > 1)) diffs.push(`${e.id} ${e.box.map(Math.round)} -> ${b[i].id} ${b[i].box.map(Math.round)}`)
        })
        total += a.length
        bad += diffs.length
        console.log(`${size[0]} ${locale} ${name}: ${a.length} elements, ${diffs.length} differences`, diffs.slice(0, 4).join(' | '))
      }
  console.log(`total ${total} elements, ${bad} differences`)
  await browser.close()
  process.exit(bad ? 1 : 0)
})()
