/**
 * QA measurement (not part of factory-e2e): frame times on a phone profile with the CPU slowed 4x, while a sheet opens
 * and while the page scrolls under the glass header, before the restyle and after it, in turns.
 *   NODE_PATH=<factory>/tools/browser/node_modules BEFORE_URL=... AFTER_URL=... node tests/e2e/smoothness.cjs
 */
const { chromium, devices } = require(`${process.env.NODE_PATH}/@playwright/test`)

const RUNS = Number(process.env.RUNS ?? 7)

const frames = (page, ms, scroll) =>
  page.evaluate(
    ({ ms, scroll }) =>
      new Promise((resolve) => {
        const gaps = []
        let first
        let last
        let step = 14
        const tick = (now) => {
          if (last !== undefined) gaps.push(now - last)
          first ??= now
          last = now
          if (scroll) {
            const end = document.documentElement.scrollHeight - innerHeight
            if (scrollY >= end - 1) step = -14
            if (scrollY <= 0) step = 14
            scrollBy(0, step)
          }
          if (now - first < ms) requestAnimationFrame(tick)
          else resolve(gaps)
        }
        requestAnimationFrame(tick)
      }),
    { ms, scroll },
  )

async function once(browser, url, scheme) {
  const context = await browser.newContext({ ...devices['Pixel 7'], colorScheme: scheme, serviceWorkers: 'block' })
  const page = await context.newPage()
  await page.addInitScript(() => {
    for (const [k, v] of [['kaffe.mode', 'brew'], ['kaffe.locale', 'en'], ['kaffe.welcomed', '1']]) localStorage.setItem(k, v)
  })
  // CONTROL=1 makes the "after" side do 40 ms of extra work every frame: the numbers must show it.
  if (process.env.CONTROL && url === process.env.AFTER_URL)
    await page.addInitScript(() => {
      const busy = () => {
        const t = performance.now()
        while (performance.now() - t < 40);
        requestAnimationFrame(busy)
      }
      requestAnimationFrame(busy)
    })
  await page.goto(url)
  await page.waitForLoadState('networkidle')
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const out = {}
  // Sheet: from the tap until well after the 300 ms slide.
  const sheet = frames(page, 700, false)
  await page.getByTestId('tile-coffee').click()
  out.sheet = await sheet
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  out.scrollBrew = await frames(page, 2500, true)
  await page.evaluate(() => scrollTo(0, 0))
  await page.getByRole('button', { name: 'How Kaffe works' }).filter({ visible: true }).first().click()
  await page.getByTestId('science-page').waitFor()
  await page.waitForTimeout(600)
  out.scrollScience = await frames(page, 2500, true)
  await context.close()
  return out
}

;(async () => {
  const browser = await chromium.launch()
  const all = {}
  for (let run = 0; run < RUNS; run++)
    for (const scheme of ['light', 'dark'])
      for (const [side, url] of run % 2 ? [['after', process.env.AFTER_URL], ['before', process.env.BEFORE_URL]] : [['before', process.env.BEFORE_URL], ['after', process.env.AFTER_URL]])
        for (const [what, gaps] of Object.entries(await once(browser, url, scheme))) (all[`${what} ${scheme} ${side}`] ??= []).push(gaps)
  console.log('what scheme side | median frame ms | 95th percentile ms | frames over 34 ms, %  (all runs pooled)')
  for (const [key, runs] of Object.entries(all).sort()) {
    const g = runs.flat().sort((a, b) => a - b)
    const at = (q) => g[Math.floor(q * (g.length - 1))].toFixed(1)
    console.log(`${key} | ${at(0.5)} | ${at(0.95)} | ${((100 * g.filter((x) => x > 34).length) / g.length).toFixed(1)}  (${g.length} frames)`)
  }
  await browser.close()
})()
