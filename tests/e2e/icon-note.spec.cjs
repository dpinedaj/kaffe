// The note under Colours, from 320 to 1920 px wide: whole, uncovered and only for an installed app.
const { test, expect } = require(process.env.NODE_PATH ? `${process.env.NODE_PATH}/@playwright/test` : '@playwright/test')
const path = require('node:path')
const { ROOT, URL_, host, menuButton } = require('./pwa-host.cjs')
const { buildDir } = require('./run-build.cjs')

const WIDTHS = [320, 360, 390, 412, 600, 640, 768, 834, 1023, 1024, 1280, 1440, 1920]
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  desktop: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
}
// The approved texts, word for word from design/MOCKS.md at commit ac4901b. Kept here because that file
// only describes the newest mocks. Not taken from src/i18n: the app would be compared with itself.
const MOCK = {
  android: {
    en: 'The app icon can take a day or more to match: close and reopen Kaffe. An old icon never changes? Back up first (“Back up or restore”), remove Kaffe, then install it again.',
    es: 'El ícono de la app puede tardar un día o más en cambiar: cierra y vuelve a abrir Kaffe. ¿Sigue un ícono viejo? Primero haz una copia (“Respaldo y restauración”), quita Kaffe e instálala de nuevo.',
  },
  ios: {
    en: 'The Home Screen icon may stay as it was when you added Kaffe. To match these colours, back up first (“Back up or restore”), remove Kaffe, then add it again.',
    es: 'El ícono en la pantalla de inicio puede quedarse como estaba cuando agregaste Kaffe. Para que use estos colores, primero haz una copia (“Respaldo y restauración”), quita Kaffe y agrégala de nuevo.',
  },
  desktop: {
    en: 'In Chrome, the app icon can take a day or more to match; check the app’s menu for “Review app update”. Still the old icon? Back up first (“Back up or restore”), remove Kaffe, then install it again.',
    es: 'En Chrome, el ícono de la app puede tardar un día o más en cambiar; busca en el menú de la app la opción para revisar la actualización. ¿Sigue el ícono viejo? Primero haz una copia (“Respaldo y restauración”), quita Kaffe e instálala de nuevo.',
  },
}

test.beforeAll(async () => {
  test.setTimeout(180_000)
  await buildDir()
})

for (const device of Object.keys(UA)) {
  for (const locale of ['en', 'es']) {
    for (const installed of [true, false]) {
      test(`A5: ${device} ${locale}, ${installed ? 'installed' : 'not installed'}, 320 to 1920 px`, async () => {
        test.setTimeout(120_000)
        const h = await host()
        try {
          const page = h.context.pages()[0]
          await page.addInitScript(({ ua, locale, installed }) => {
            localStorage.setItem('kaffe.locale', locale)
            Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua })
            if (ua.includes('iPhone')) Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined })
            if (installed) {
              const real = window.matchMedia.bind(window)
              window.matchMedia = (q) => (q === '(display-mode: standalone)' ? { matches: true, addEventListener() {}, removeEventListener() {} } : real(q))
            }
          }, { ua: UA[device], locale, installed })
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: width < 600 ? 700 : 800 })
            await page.goto(URL_)
            await menuButton(page).click()
            await expect(page.locator('[data-colour="green"]')).toBeVisible()
            const note = page.getByTestId('icon-note')
            if (!installed) {
              await expect(note).toHaveCount(0)
              continue
            }
            await expect(note).toHaveText(MOCK[device][locale])
            await note.scrollIntoViewIfNeeded()
            const cut = await note.evaluate((el) => {
              const range = document.createRange()
              range.selectNodeContents(el)
              const menu = el.closest('[role="menu"]').getBoundingClientRect()
              const bad = []
              for (const r of range.getClientRects()) {
                if (r.left < Math.max(0, menu.left) || r.right > Math.min(innerWidth, menu.right) || r.top < menu.top || r.bottom > Math.min(innerHeight, menu.bottom)) bad.push('outside')
                for (const x of [r.left + 2, r.left + r.width / 2, r.right - 2]) {
                  const top = document.elementFromPoint(x, r.top + r.height / 2)
                  if (top !== el) bad.push(`covered by ${top?.closest('[aria-label]')?.getAttribute('aria-label') ?? top?.tagName}`)
                }
              }
              if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight) bad.push('clipped')
              return [...new Set(bad)]
            })
            if (['android en', 'android es'].includes(`${device} ${locale}`) || width === 320 || width === 1920) await page.screenshot({ path: path.join(ROOT, 'qa-artifacts/t_b1bca66a', `note-${device}-${locale}-${width}.png`) })
            expect(cut, `${width} px`).toEqual([])
          }
        } finally {
          await h.close()
        }
      })
    }
  }
}
