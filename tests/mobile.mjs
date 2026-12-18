import { webkit } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { examples } from './editions.mjs'
import { load } from '../scripts/quality.mjs'
import { noteGroups } from '../src/engine.ts'
const catalog = await load('public/catalog.json')
const photos = await load('catalog/photos.json')
const server = process.env.SILLAGE_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4223 } })
const url = process.env.SILLAGE_URL || server.resolvedUrls.local[0]
const browser = await webkit.launch({ executablePath: process.env.WEBKIT_BIN })
const errors = []
try {
  const ctx = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 440, height: 956 },
    deviceScaleFactor: 2,
  })
  const pg = await ctx.newPage()
  pg.setDefaultTimeout(9000)
  pg.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => pg.getByRole('button', { name, exact: true }).first()
  const capture = async (name) => {
    if (!process.env.SNAPS) return
    await pg.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        [...document.querySelectorAll('img')]
          .filter((i) => i.getBoundingClientRect().top < innerHeight)
          .map((i) => i.decode()),
      )
    })
    await pg.screenshot({
      path: process.env.SNAPS + '/' + name + '.png',
      animations: 'disabled',
      scale: 'css',
    })
  }
  const safe = async (name) =>
    assert.equal(
      await pg.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('.stratum button')].every(
            (n) => n.scrollWidth <= n.clientWidth + 2,
          ),
      ),
      true,
      name,
    )
  await pg.goto(url)
  await pg.waitForSelector('.feature')
  await pg.waitForFunction(() => !!navigator.serviceWorker.controller)
  assert.equal(
    await pg.evaluate(async () => (await (await fetch('catalog.json')).json()).revision),
    catalog.revision,
  )
  await capture('Discover')
  await button('Settings and backups').click()
  await pg.getByText('Database', { exact: true }).waitFor()
  await button('Close').click()
  await pg.evaluate(
    async (files) => {
      for (const f of files) {
        const i = new Image()
        i.src = f
        await i.decode()
        if (i.naturalWidth < 30) throw Error(f)
      }
    },
    Object.values(photos).map((p) => p.file),
  )
  console.log('Catalog revision and all ' + Object.keys(photos).length + ' image decodes passed')
  for (const [q, id] of examples) {
    const p = catalog.items.find((x) => x.id === id)
    await pg.goto(url + '#Search')
    const field = pg.getByRole('textbox', { name: 'Search fragrances' })
    await field.fill(q)
    const card = pg.locator('.hit').first()
    await pg.waitForFunction(
      (name) => document.querySelector('.hit')?.getAttribute('aria-label') === name,
      'Open ' + p.brand + ' ' + p.name,
    )
    if (id === 'armaf-odyssey-spectra') await capture('Results')
    await card.click()
    await pg.waitForURL('**/#fragrance/' + id)
    const hero = pg.locator('.hero')
    await hero.waitFor()
    assert.equal(await pg.locator('.identity h1').innerText(), p.name)
    assert(
      (await pg.locator('.identity').innerText()).toLowerCase().includes(p.brand.toLowerCase()),
    )
    assert((await pg.locator('.identity').innerText()).includes(p.concentration))
    if (p.image) {
      assert.equal(await hero.locator('.bottle').getAttribute('src'), p.image)
      await hero.locator('img').evaluate((i) => i.decode())
      assert.equal(
        await hero.locator('img').evaluate((i) => getComputedStyle(i).objectFit),
        'contain',
      )
    } else assert.equal(await hero.locator('.fallback').count(), 1)
    assert.equal(await pg.locator('.hero .botanical,.mini .botanical,.art .botanical').count(), 0)
    const content = await pg.locator('.detail').innerText()
    assert(!/Unavailable|Unplaced|concept bottle/i.test(content))
    const groups = noteGroups(p)
    for (let i = 0; i < groups.length; i++) {
      const section = pg.locator('.stratum').nth(i)
      assert.equal(await section.locator('button').count(), groups[i].notes.length)
      assert(content.includes(groups[i].title))
    }
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
      [440, 956],
    ]) {
      await pg.setViewportSize({ width, height })
      await safe(q + ' at ' + width)
      if (width === 375 && id === 'initio-narcotic-delight') await capture('Flat-notes')
    }
    if (id === 'armaf-odyssey-spectra') await capture('Spectra')
    if (id === 'dior-sauvage-eau-de-toilette') await capture('Dior')
    if (id === 'tom-ford-tobacco-vanille' || id === 'creed-oud-zarian') {
      await pg.locator('.pyramid').evaluate((el) => window.scrollTo(0, el.offsetTop - 62))
      await capture(id === 'tom-ford-tobacco-vanille' ? 'Notes' : 'Oud')
    }
    if (id === 'dior-sauvage-eau-de-parfum') {
      await pg.locator('.rate').evaluate((el) => window.scrollTo(0, el.offsetTop - 8))
      await capture('Profile')
    }
    if (id === 'chanel-no-5-edp') {
      await hero.locator('img').evaluate((i) => (i.src = 'data:image/jpeg;base64,AA=='))
      await hero.locator('.fallback').waitFor()
    }
    await button('Favorite ' + p.name).click()
    await button('Rate 4 out of 5').click()
    await button('Edit collection').click()
    await button('Wishlist').click()
    await button('Save changes').click()
    await pg.locator('dialog').waitFor({ state: 'detached' })
    await pg.reload()
    await pg.waitForSelector('.hero')
    assert.equal(await button('Favorite ' + p.name).getAttribute('aria-pressed'), 'true')
    assert.equal(await button('Rate 4 out of 5').getAttribute('aria-pressed'), 'true')
    const note = pg.locator('.pyramid button').first(),
      label = await note.innerText()
    await note.click()
    await button('Remove ' + label).waitFor()
    await button('Clear all').click()
    console.log('Verified', q)
  }
  await button('Collection').click()
  await pg.getByText(examples.length + ' fragrances', { exact: true }).waitFor()
  await capture('Collection')
  assert.deepEqual(errors, [])
  console.log('WebKit mobile layouts, results, interactions and persistence passed', url)
} catch (e) {
  const page = browser.contexts()[0]?.pages()[0]
  if (page) {
    console.log((await page.locator('body').innerText()).slice(0, 550))
    if (process.env.SNAPS)
      await page.screenshot({ path: process.env.SNAPS + '/mobile-error.png', scale: 'css' })
  }
  throw e
} finally {
  await browser.close()
  await server?.close()
}
