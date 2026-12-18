import { webkit, chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
import assert from 'node:assert/strict'

const old = resolve(process.env.PREVIOUS_DIST),
  next = resolve('dist')
const snaps = process.env.SNAPS
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
}
for (const impl of [webkit, chromium]) {
  let root = old
  const server = createServer(async (req, res) => {
    try {
      const name = new URL(req.url, 'http://localhost').pathname
      if (!name.startsWith('/sillage/')) throw Error()
      const file = resolve(root, name.slice(9) || 'index.html')
      if (!file.startsWith(root + sep)) throw Error()
      const b = await readFile(file)
      res.writeHead(200, {
        'Content-Type': types[extname(file)] || 'text/plain',
        'cache-control': 'no-cache',
      })
      res.end(b)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const origin = 'http://127.0.0.1:' + server.address().port + '/sillage/'
  const browser = await impl.launch({
    executablePath: impl === webkit ? process.env.WEBKIT_BIN : process.env.BROWSER_BIN,
  })
  try {
    const ctx = await browser.newContext({
      viewport: { width: 440, height: 956 },
      isMobile: true,
      hasTouch: true,
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(18000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const btn = (name) => page.getByRole('button', { name, exact: true }).first()
    const snap = async (name) => {
      if (snaps && impl === webkit) {
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({ path: snaps + '/' + name + '.png' })
      }
    }
    await page.goto(origin + '#fragrance/tom-ford-tobacco-vanille')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await btn('Favorite Tobacco Vanille').click()
    await btn('Edit collection').click()
    await btn('Wishlist').click()
    await btn('4 stars').click()
    await page.locator('textarea').fill('Upgrade check')
    await btn('Save changes').click()
    await page.getByText('Upgrade check', { exact: true }).waitFor()
    await page.locator('.pyramid').evaluate((el) => window.scrollTo(0, el.offsetTop - 65))
    await snap('Before')
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.reload()
    await page.getByText('Upgrade check', { exact: true }).waitFor()
    await page.evaluate(() => caches.open('unrelated-origin-app'))
    root = next
    await page.evaluate(async () => {
      const r = await navigator.serviceWorker.ready
      await r.update()
    })
    await btn('Install available update').click()
    await page.waitForSelector('.stratum')
    await page.getByText('Upgrade check', { exact: true }).waitFor()
    assert.equal(await btn('Favorite Tobacco Vanille').getAttribute('aria-pressed'), 'true')
    assert.equal(await btn('Rate 4 out of 5').getAttribute('aria-pressed'), 'true')
    await btn('Edit collection').click()
    assert.equal(await btn('Wishlist').getAttribute('aria-pressed'), 'true')
    await btn('Close').click()
    assert(await page.evaluate(() => caches.has('unrelated-origin-app')))
    await ctx.setOffline(true)
    await page.goto(origin + '#fragrance/armaf-odyssey-spectra')
    await page.reload()
    await page.waitForSelector('.hero img.bottle')
    await page.locator('.hero img.bottle').evaluate((i) => i.decode())
    assert(
      await page.evaluate(
        async () => (await caches.keys()).filter((k) => k.startsWith('sillage-')).length === 1,
      ),
    )
    assert.deepEqual(errors, [])
    console.log(impl.name(), '1.0 upgrade, favorites, memo, rating, wishlist, offline photo passed')
  } finally {
    await browser.close()
    server.close()
  }
}
