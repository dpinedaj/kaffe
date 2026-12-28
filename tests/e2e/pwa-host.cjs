// Serves a build as https://dpinedaj.github.io/kaffe/ (mapped to this machine, nothing leaves it) in a real Chromium
// with its own throwaway home, so an install, the service worker and "already installed" behave as on the live site.
const { chromium, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const { execFileSync } = require('node:child_process')
const { createHash, X509Certificate } = require('node:crypto')
const fs = require('node:fs')
const https = require('node:https')
const path = require('node:path')
const { buildDir, tempDir } = require('./run-build.cjs')

const ROOT = path.resolve(__dirname, '../..')
const URL_ = 'https://dpinedaj.github.io/kaffe/'
const APP_ID = URL_
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }

/** Serves `dir`, or else this run's build of the current code. */
async function host({ dir, viewport } = {}) {
  dir ??= await buildDir()
  const tmp = tempDir('pwa-')
  const key = path.join(tmp, 'key.pem')
  const cert = path.join(tmp, 'cert.pem')
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=dpinedaj.github.io', '-addext', 'subjectAltName=DNS:dpinedaj.github.io'], { stdio: 'ignore' })
  const spki = createHash('sha256').update(new X509Certificate(fs.readFileSync(cert)).publicKey.export({ type: 'spki', format: 'der' })).digest('base64')
  const site = { dir }
  const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
    let file = new URL(req.url, URL_).pathname.replace(/^\/kaffe\//, '')
    if (!file || file.endsWith('/')) file += 'index.html'
    const full = path.join(site.dir, file)
    if (!fs.existsSync(full)) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream' }).end(fs.readFileSync(full))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const profile = path.join(tmp, 'profile')
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    viewport: viewport ?? { width: 1280, height: 720 },
    env: { ...process.env, HOME: tmp, XDG_DATA_HOME: `${tmp}/share`, XDG_CONFIG_HOME: `${tmp}/config`, XDG_DESKTOP_DIR: `${tmp}/Desktop` },
    args: [`--ignore-certificate-errors-spki-list=${spki}`, `--host-resolver-rules=MAP dpinedaj.github.io 127.0.0.1:${server.address().port}`],
  })
  await context.addInitScript(() => {
    localStorage.setItem('kaffe.welcomed', '1')
    localStorage.setItem('kaffe.mode', 'brew')
    if (!localStorage.getItem('kaffe.locale')) localStorage.setItem('kaffe.locale', 'en')
    window.__offers = []
    window.addEventListener('beforeinstallprompt', () => window.__offers.push(document.querySelector('link[rel="manifest"]').getAttribute('href')))
  })
  const close = async () => {
    await context.close()
    server.closeAllConnections()
    server.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  return { context, site, server, profile, close }
}

/** The manifest Chromium itself holds for the page (DevTools protocol), with the app id it derives. */
async function chromeManifest(page) {
  const cdp = await page.context().newCDPSession(page)
  const m = await cdp.send('Page.getAppManifest')
  const { appId } = await cdp.send('Page.getAppId')
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  await cdp.detach()
  const data = JSON.parse(m.data)
  return {
    url: m.url.replace(URL_, ''),
    errors: [...m.errors, ...installabilityErrors],
    appId,
    app: [data.id, data.start_url, data.scope],
    icons: data.icons.map((i) => i.src),
  }
}

/** Installs, launches or uninstalls through Chromium's own install machinery. */
async function pwa(page, method, params) {
  const cdp = await page.context().newCDPSession(page)
  const result = await cdp.send(`PWA.${method}`, params)
  await cdp.detach()
  return result
}

/** RGBA pixels of each image as Chromium decodes (and, for SVG, draws) it. */
async function pixels(page, buffers, size) {
  return page.evaluate(
    async ({ sources, size }) => {
      const out = []
      for (const source of sources) {
        const img = new Image()
        img.src = source
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const g = canvas.getContext('2d', { willReadFrequently: true })
        g.drawImage(img, 0, 0, size, size)
        out.push(Array.from(g.getImageData(0, 0, size, size).data))
      }
      return out
    },
    { sources: buffers.map((b) => `data:image/${b.subarray(1, 4).toString() === 'PNG' ? 'png' : 'svg+xml'};base64,${b.toString('base64')}`), size },
  )
}

/** Chrome's imageDiffValue: the mean difference over all pixels and the four channels, in %. */
const difference = (a, b) => (100 * a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0)) / 255 / a.length

async function ready(page) {
  await page.goto(URL_)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
}

const menuButton = (page) => page.getByRole('button', { name: /^Men[uú]$/ }).filter({ visible: true })
async function pick(page, id) {
  const option = page.locator(`[data-colour="${id}"]`)
  if (!(await option.isVisible())) await menuButton(page).click()
  await option.click()
}

module.exports = { ROOT, URL_, APP_ID, host, chromeManifest, pwa, pixels, difference, ready, menuButton, pick }
