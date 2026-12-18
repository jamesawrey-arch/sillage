import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
const root = path.resolve('test-results')
await fs.mkdir(root, { recursive: true })
const profile = await fs.mkdtemp(path.join(root, 'profile-'))
const server = process.env.SILLAGE_URL
  ? null
  : await preview({ preview: { port: 4186, host: '127.0.0.1' } })
const base = process.env.SILLAGE_URL || server.resolvedUrls.local[0]
let b, pg
const errors = []
try {
  b = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.BROWSER_BIN,
    headless: true,
    args: ['--disable-gpu', '--disable-background-networking'],
    viewport: { width: 440, height: 956 },
    hasTouch: true,
    isMobile: true,
  })
  const ctx = b
  pg = await ctx.newPage()
  pg.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  pg.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 125))
  })
  pg.setDefaultTimeout(6500)
  const btn = (name) => pg.getByRole('button', { name, exact: true }).first(),
    click = (name) => btn(name).click(),
    see = (text) => pg.getByText(text, { exact: true }).first().waitFor()
  const snap = async (id) => {
    await pg.evaluate(() => document.fonts.ready)
    if (process.env.SNAPS)
      await pg.screenshot({ path: process.env.SNAPS + '/' + id + '.png', animations: 'disabled' })
  }
  const field = pg.getByRole('textbox', { name: 'Search fragrances' })
  const search = async (q) => {
    await field.fill(q)
    await pg.waitForTimeout(240)
    await field.press('Enter')
    await pg.waitForTimeout(230)
  }
  console.log('Testing', base)
  await pg.goto(base)
  await see('Explore by note')
  const data = await pg.evaluate(async () => (await (await fetch('catalog.json')).json()).items)
  const count = (names, skip, brand) =>
    data.filter(
      (p) =>
        names.every((n) => p.notes.includes(n)) &&
        !p.notes.includes(skip) &&
        (!brand || p.brand === brand),
    ).length
  const vt = count(['Vanilla', 'Tobacco'])
  const amber = count(['Vanilla', 'Tobacco', 'Amber'])
  const noCinnamon = count(['Vanilla', 'Tobacco', 'Amber'], 'Cinnamon')
  const layers = data.filter(
    (p) =>
      p.top.includes('Bergamot') &&
      p.heart.includes('Lavender') &&
      p.base.includes('Vanilla') &&
      p.base.includes('Sandalwood'),
  ).length
  assert.ok(vt >= 26 && layers >= 8 && noCinnamon >= 8 && noCinnamon < amber)
  await pg.waitForFunction(() => !!navigator.serviceWorker.controller)
  await snap('home')
  const manifest = await pg.evaluate(async () => await (await fetch('manifest.webmanifest')).json())
  assert.equal(manifest.display, 'standalone')
  const cdp = await ctx.newCDPSession(pg)
  await cdp.send('Page.enable')
  assert.deepEqual((await cdp.send('Page.getAppManifest')).errors, [])
  assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, [])
  console.log('Manifest and browser installability passed')
  await click('Search')
  await search('Vanilla + Tobacco')
  await see(vt + ' matches')
  await snap('search')
  await click('Open Parfums de Marly Herod')
  await see('Note pyramid')
  await snap('detail')
  await click('Favorite Herod')
  await click('Edit collection')
  await click('Currently own')
  await click('4 stars')
  await pg.locator('textarea').fill('test-memo')
  await click('Save changes')
  await pg.reload()
  await see('test-memo')
  await click('Compare')
  await click('Add scent')
  await search('Tom Ford + Tobacco')
  await see('1 match')
  await click('Open Tom Ford Tobacco Vanille')
  await click('Compare')
  await see('Shared notes')
  await click('Add scent')
  await search('Naxos')
  await click('Open Xerjoff Naxos')
  await click('Compare')
  await see('Vanilla · 3')
  await snap('compare')
  console.log('Collection saved and comparison passed')
  await pg.locator('nav').getByText('Collection').click()
  await click('Currently own')
  await click('Settings and backups')
  const pending = pg.waitForEvent('download')
  await click('Export collection JSON')
  const backup = await fs.readFile(await (await pending).path())
  assert.equal(JSON.parse(backup).shelf['parfums-de-marly-herod'].memo, 'test-memo')
  await click('Close')
  await click('Open Parfums de Marly Herod')
  await click('Edit collection')
  pg.once('dialog', (d) => d.accept())
  await click('Remove from collection')
  await click('Collection')
  await see('0 fragrances')
  await click('Settings and backups')
  pg.once('dialog', (d) => d.accept())
  await pg
    .locator('input[type=file]')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup })
  await see('1 fragrance')
  await click('Notes')
  await click('Reset')
  const choose = async (n, k) => {
    await click(k)
    await pg.getByRole('searchbox').fill(n)
    await click(n)
  }
  await choose('Bergamot', 'Top')
  await choose('Lavender', 'Heart')
  await choose('Vanilla', 'Base')
  await choose('Sandalwood', 'Base')
  await snap('layers')
  await click('Show ' + layers + ' on-device matches')
  await see(layers + ' matches')
  await click('Clear all')
  await search('vanila + tobaco + amber')
  await see(amber + ' matches')
  await click('Exclude note')
  await pg.getByRole('searchbox').fill('cinnamon')
  await click('Cinnamon')
  await click('Show ' + noCinnamon + ' on-device matches')
  await click('Any')
  await pg.waitForTimeout(150)
  assert.ok((await pg.locator('.count h2').innerText()) !== noCinnamon + ' matches')
  await click('Match all')
  await click('Best match')
  await click('Alphabetical')
  await see(noCinnamon + ' matches')
  await click('Filters')
  await pg.locator('select').first().selectOption('Tom Ford')
  await click('Show 0 matches')
  await see('No matching scents')
  await click('Reset search')
  console.log('Import, layers, exclusion, categories, sorting passed')
  for (const width of [320, 375, 390, 440, 820]) {
    await pg.setViewportSize({ width, height: 840 })
    await click('Discover')
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await click('Search')
    await search('vanilla + tobacco')
    await see(vt + ' matches')
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (width === 375) await snap('small')
    await click('Clear all')
  }
  await pg.setViewportSize({ width: 440, height: 956 })
  await pg.evaluate(() => window.scrollTo(0, 100000))
  await pg.waitForTimeout(240)
  assert.ok((await pg.locator('article').count()) < 30)
  assert.ok((await pg.locator('article').count()) > 0)
  await pg.evaluate(() => window.scrollTo(0, 0))
  if (process.env.TEST_10ML) {
    await search('Vanilla + Tobacco')
    await click('Online')
    await pg.locator('article').first().waitFor({ timeout: 21000 })
    await click('Load more results')
    await pg.waitForTimeout(700)
    await pg.locator('article .hit').first().click()
    await see('Data: 10ML Fragrance Index')
    await pg.reload()
    await see('Data: 10ML Fragrance Index')
    console.log('10ML lookup and caching passed')
  }
  await click('Discover')
  await ctx.setOffline(true)
  await pg.reload()
  await see('Explore by note')
  await click('Search')
  await search('Dior + Vanilla')
  await see(count(['Vanilla'], undefined, 'Dior') + ' matches')
  await click('Collection')
  await click('Open Parfums de Marly Herod')
  await see('test-memo')
  await click('Cinnamon')
  await btn('Remove Cinnamon').waitFor()
  assert.deepEqual(errors, [])
  console.log('Offline launch, history, notes and restored rating passed')
} catch (e) {
  if (pg) {
    console.log((await pg.locator('body').innerText()).slice(0, 690))
    if (process.env.SNAPS) await pg.screenshot({ path: process.env.SNAPS + '/fail.png' })
  }
  throw e
} finally {
  await b?.close()
  await server?.close()
  if (path.dirname(profile) === root && path.basename(profile).startsWith('profile-'))
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
