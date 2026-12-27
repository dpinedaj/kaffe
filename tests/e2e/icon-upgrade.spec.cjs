// From Kaffe 1.7.1 (616f14d), installed with its service worker and cache in place, to this build at the same address.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const { execFileSync, execSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { ROOT, URL_, APP_ID, host, chromeManifest, pwa, ready, menuButton } = require('./pwa-host.cjs')

const OLD = '616f14d'
let old

test.beforeAll(() => {
  test.setTimeout(300_000)
  if (!process.env.QA_SKIP_BUILD) execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore' })
  old = fs.mkdtempSync(path.join(os.tmpdir(), 'kaffe-171-'))
  execSync(`git archive ${OLD} | tar -x -C "${old}"`, { cwd: ROOT })
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(old, 'node_modules'))
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: old, stdio: 'ignore' })
})
test.afterAll(() => old && fs.rmSync(old, { recursive: true, force: true }))

/** Each icon the page links now, as the page receives it through its service worker, against this build's file. */
async function icons(page) {
  const got = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]').href
    const manifest = await (await fetch(link)).json()
    const urls = [...manifest.icons.map((i) => new URL(i.src, link).href), document.querySelector('link[rel="apple-touch-icon"]').href]
    return Promise.all(urls.map(async (u) => [u, Array.from(new Uint8Array(await (await fetch(u)).arrayBuffer()))]))
  })
  return got.map(([url, bytes]) => {
    const file = new URL(url).pathname.replace('/kaffe/', '')
    return { file, same: Buffer.from(bytes).equals(fs.readFileSync(path.join(ROOT, 'public', file))) }
  })
}

test('A2: an installed 1.7.1 with Coffee cherry gets the cherry manifest and icons, as the same app', async ({ viewport }) => {
  const h = await host({ dir: path.join(old, 'dist'), viewport })
  try {
    const page = h.context.pages()[0]
    await ready(page)
    await page.evaluate(() => localStorage.setItem('kaffe.colours', 'cherry'))
    await page.reload()
    const before = await chromeManifest(page)
    expect(before).toMatchObject({ url: 'manifest.webmanifest', appId: APP_ID })
    await pwa(page, 'install', { manifestId: APP_ID })
    const oldCache = await page.evaluate(async () => (await caches.keys()).filter((k) => k !== 'kaffe-fonts'))

    h.site.dir = path.join(ROOT, 'dist')
    // First load after the deploy: the 1.7.1 worker and its cache still answer.
    await page.reload()
    expect(await page.evaluate(async () => (await caches.keys()).filter((k) => k !== 'kaffe-fonts'))).toEqual(expect.arrayContaining(oldCache))
    await expect(page.getByRole('button', { name: /^Menu$/ }).filter({ visible: true })).toBeVisible()
    const check = async (when) => {
      const m = await chromeManifest(page)
      expect(m, when).toMatchObject({ url: 'manifest-cherry.webmanifest', errors: [], appId: before.appId, app: before.app })
      expect(m.icons.every((i) => i.includes('cherry')), when).toBe(true)
      const got = await icons(page)
      expect(got.map((i) => i.file), when).toEqual(['icon-cherry-192.png', 'icon-cherry-512.png', 'maskable-cherry-512.png', 'icon-cherry.svg', 'apple-touch-icon-cherry.png'].map((f) => `icons/${f}`))
      expect(got.filter((i) => !i.same), when).toEqual([])
    }
    await check('old worker')

    // The new worker installs; the person takes the update from the menu.
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update())
    await menuButton(page).click()
    const reloaded = page.waitForEvent('load')
    await page.getByRole('menuitem', { name: /Update/ }).click()
    await reloaded
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k !== 'kaffe-fonts'))).not.toEqual(oldCache)
    await check('new worker')
    await expect.poll(() => page.evaluate(async () => (await navigator.getInstalledRelatedApps()).length)).toBeGreaterThan(0)
    await menuButton(page).click()
    await expect(page.locator('[data-colour="cherry"]')).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Install Kaffe' })).toHaveCount(0)
    expect(fs.readdirSync(path.join(h.profile, 'Default/Web Applications/Manifest Resources'))).toHaveLength(1)
  } finally {
    await h.close()
  }
})
