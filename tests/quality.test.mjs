import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, createIndex, noteGroups } from '../src/engine.ts'
import { reconcile, backup, restore, initial } from '../src/data.ts'
import { verify, checkPhotos, load, digest } from '../scripts/quality.mjs'
import { examples } from './editions.mjs'

const catalog = await load('public/catalog.json')
const photos = await load('catalog/photos.json')
const search = createIndex(catalog)
test('published catalog, local photo hashes and attribution', async () => {
  const { revision, updated, ...data } = catalog
  assert.equal(revision, digest(JSON.stringify(data)).slice(0, 16))
  assert.equal(data.photoRevision, digest(JSON.stringify(photos)))
  assert(Number.isFinite(Date.parse(updated)))
  verify(catalog, catalog)
  await checkPhotos(photos)
  const files = (await (await import('node:fs/promises')).readdir('public/photos')).sort()
  assert.deepEqual(files, [...new Set(Object.values(photos).map((x) => x.file.slice(7)))].sort())
  assert(data.items.length >= 1543 && data.items.filter((p) => p.year === 2026).length >= 15)
  for (const x of Object.values(data.redirects)) assert(data.items.find((p) => p.id === x))
  for (const p of data.items) {
    if (p.image) assert.equal(photos[p.id]?.type, 'bottle')
    assert.equal(p.image, photos[p.id]?.file)
    assert(!p.art)
    for (const k of ['top', 'heart', 'base']) assert.equal(p[k].length, new Set(p[k]).size)
  }
})
test('never install duplicate, missing, partial or confused editions', () => {
  const first = catalog.items[0]
  for (const items of [
    catalog.items.slice(1),
    [...catalog.items, first],
    [...catalog.items, { ...first, id: 'other' }],
    [{ ...first, top: [], heart: [], base: [] }, ...catalog.items.slice(1)],
    [{ ...first, concentration: 'Bad' }, ...catalog.items.slice(1)],
  ])
    assert.throws(() => verify({ ...catalog, items }, catalog))
})
test('redirects survive conflicts, backup and restore without losing either memo or rating', () => {
  for (const [a, b] of Object.entries(catalog.redirects)) {
    const state = reconcile(
      {
        ...initial,
        recent: [a, b],
        compare: [a],
        shelf: {
          [a]: { lists: ['Wishlist'], rating: 3, memo: 'old' },
          [b]: { lists: ['Favorite'], rating: 5, memo: 'new' },
        },
      },
      catalog.redirects,
    )
    assert.deepEqual(state.recent, [b])
    assert.deepEqual(state.compare, [b])
    assert.deepEqual(state.shelf[b].lists, ['Favorite', 'Wishlist'])
    assert.equal(state.shelf[b].rating, 5)
    assert.match(state.shelf[b].memo, /new.*old.*3 \/ 5/s)
    assert.deepEqual(restore(backup(state), initial).shelf, state.shelf)
  }
})
test('flat, partial and repeated notes are never guessed or moved', () => {
  const sample = { notes: ['Honey', 'Rose', 'Vanilla'], top: [], heart: [], base: [] }
  assert.deepEqual(
    noteGroups(sample).map((x) => x.title),
    ['Fragrance Notes'],
  )
  const rows = noteGroups({ ...sample, top: ['Rose'], base: ['Rose', 'Vanilla'] })
  assert.deepEqual(
    rows.map((x) => x.title),
    ['Top Notes', 'Base Notes', 'Additional Notes'],
  )
  assert.deepEqual(rows[2].notes, ['Honey'])
  const spect = 'armaf-odyssey-spectra'
  for (const key of ['top', 'heart', 'base'])
    assert.equal(
      search({ ...blank, chips: [{ key, value: 'Cinnamon' }] }).ids.includes(spect),
      key !== 'base',
    )
  assert.deepEqual(search({ ...blank, q: 'YSL Y EDP' }).ids, ['ysl-y-eau-de-parfum'])
  assert.deepEqual(search({ ...blank, q: 'Dior Sauvage EDT' }).ids, [
    'dior-sauvage-eau-de-toilette',
  ])
})
for (const [q, id, c] of examples)
  test('edition · ' + q, () => {
    const found = search({ ...blank, q })
    assert.equal(found.ids[0], id)
    const p = catalog.items.find((x) => x.id === id)
    assert.equal(p.concentration, { EDP: 'Eau de Parfum', EDT: 'Eau de Toilette' }[c] || c)
    assert(p.brand && p.brandUrl && p.notes.length)
    assert.equal(
      noteGroups(p)
        .flatMap((r) => r.notes)
        .every((n) => p.notes.includes(n)),
      true,
    )
    for (const key of ['notes', 'top', 'heart', 'base'])
      for (const value of p[key])
        assert(search({ ...blank, chips: [{ key, value }] }).ids.includes(id))
  })
