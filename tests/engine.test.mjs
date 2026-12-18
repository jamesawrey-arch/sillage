import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { blank, createIndex, profile, similar, sortList, values } from '../src/engine.ts'
import { initial, restore, backup, online } from '../src/data.ts'
const catalog = JSON.parse(readFileSync('public/catalog.json', 'utf8'))
const run = createIndex(catalog)
const q = (q, over = {}) => run({ ...blank, q, ...over })
test('locked catalog and layer coverage', () => {
  assert.ok(catalog.items.length >= 1502)
  assert.equal(new Set(catalog.items.map((p) => p.id)).size, catalog.items.length)
  assert.ok(
    catalog.items.filter((p) => p.top.length && p.heart.length && p.base.length).length >= 1394,
  )
  assert.ok(new Set(catalog.dictionary.flatMap((t) => t.tags)).size >= 17)
  assert.ok(
    catalog.items.every(
      (p) => p.url.startsWith('https://') && p.name && p.brand && values(p).length,
    ),
  )
})
test('note combinations, text, family, aliases and corrections', () => {
  for (const [s, n] of [
    ['Vanilla + Tobacco', 26],
    ['Vanila + Tobaco', 26],
    ['Bergamot + Ambroxan', 43],
    ['Leather + Agarwood', 37],
    ['Coconut + Lime', 3],
    ['Dior + Vanilla', 6],
    ['Tom Ford + Tobacco', 1],
    ['Spice Route', 232],
    ['Herod', 1],
  ]) {
    assert.ok(q(s).ids.length >= n, s)
  }
  assert.equal(
    q('Vanilla + Tobacco', { any: true }).ids.length,
    catalog.items.filter((p) => p.notes.some((n) => ['Vanilla', 'Tobacco'].includes(n))).length,
  )
  assert.equal(
    q('Dior + Vanilla', { any: true }).ids.length,
    catalog.items.filter((p) => p.brand === 'Dior' && p.notes.includes('Vanilla')).length,
  )
  assert.ok(q('Vanil').suggestions.some((t) => t.value === 'Vanilla'))
  assert.ok(q('Tom Ford Tobac').ids.includes('tom-ford-tobacco-vanille'))
  assert.ok(q('zzqqxx').ids.length === 0)
})
test('exclusion and placements are precise', () => {
  const chips = [{ key: 'notes', value: 'Cinnamon', exclude: true }]
  assert.equal(
    q('vanilla + tobacco + amber', { chips }).ids.length,
    catalog.items.filter(
      (p) =>
        ['Vanilla', 'Tobacco', 'Amber'].every((n) => p.notes.includes(n)) &&
        !p.notes.includes('Cinnamon'),
    ).length,
  )
  const result = q('', {
    chips: [
      { key: 'top', value: 'Bergamot' },
      { key: 'heart', value: 'Lavender' },
      { key: 'base', value: 'Vanilla' },
      { key: 'base', value: 'Sandalwood' },
    ],
  })
  assert.equal(
    result.ids.length,
    catalog.items.filter(
      (p) =>
        p.top.includes('Bergamot') &&
        p.heart.includes('Lavender') &&
        p.base.includes('Vanilla') &&
        p.base.includes('Sandalwood'),
    ).length,
  )
  assert.ok(!q('Tom Ford + Tobacco', { chips: [{ key: 'base', value: 'Vanilla' }] }).ids.length)
})
test('similarity excludes self, explains overlap and applies preferences', () => {
  const p = catalog.items.find((p) => p.id === 'parfums-de-marly-herod')
  const prefs = profile(catalog.items, { [p.id]: { lists: ['Favorite'], rating: 5, memo: '' } })
  assert.ok(prefs.get('Tobacco') > 0)
  const result = similar(p, catalog.items, prefs)
  assert.equal(result.length, 6)
  assert.ok(
    result.every((m) => m.p.id !== p.id && m.shared.length && m.score >= 0 && m.score <= 100),
  )
  assert.notDeepEqual(
    result.map((m) => m.score),
    similar(p, catalog.items).map((m) => m.score),
  )
  assert.equal(sortList([{ rank: null }, { rank: 3 }, { rank: 1 }], 'Most popular')[0].rank, 1)
})
test('portable backup, bad file and prototype keys', () => {
  const shelf = { 'parfums-de-marly-herod': { lists: ['Favorite'], rating: 4, memo: 'x' } }
  const a = { ...initial, shelf }
  assert.deepEqual(restore(backup(a), initial), a)
  for (const input of [
    '{}',
    'xx',
    backup(a).replace('"rating": 4', '"rating": 7'),
    backup(a).replace('parfums-de-marly-herod', '__proto__'),
  ])
    assert.throws(() => restore(input, initial))
})
test('provider paging, note filters, credit and offline record round trip', async (t) => {
  const expected = catalog.items.find((p) => p.id === 'parfums-de-marly-herod')
  const mock = t.mock.method(globalThis, 'fetch', async (url) => {
    const p = new URL(url).searchParams
    assert.equal(p.get('notes_exclude'), 'Amber')
    return Response.json({
      total: 1,
      results: [
        {
          id: 'herod',
          name: expected.name,
          house: expected.brand,
          key_notes: ['tobacco'],
          pyramid: expected,
          longevity: 5,
          projection: 3,
        },
      ],
    })
  })
  const c = new AbortController()
  const list = await online(
    [
      { key: 'notes', value: 'Amber', exclude: true },
      { key: 'notes', value: 'Vanilla' },
      { key: 'heart', value: 'Tobacco' },
    ],
    true,
    c.signal,
  )
  assert.equal(mock.mock.calls.length, 2)
  assert.equal(list.items.length, 1)
  assert.equal(list.items[0].provider, '10ML')
  const a = {
    ...initial,
    saved: list.items,
    shelf: { '10ml:herod': { lists: ['Favorite'], rating: 4, memo: 'stored' } },
  }
  assert.equal(restore(backup(a), initial).saved[0].projection, 3)
})
test('30k-row in-memory index benchmark using replicated records for load only', () => {
  const rows = Array.from({ length: 30000 }, (_, i) => ({
    ...catalog.items[i % catalog.items.length],
    id: String(i),
  }))
  const start = performance.now()
  const fn = createIndex({ ...catalog, items: rows })
  const built = performance.now()
  const times = []
  for (const q of [
    'v',
    'va',
    'vani',
    'vanila',
    'cinnamon',
    'Dior + Vanilla',
    'Vanilla + Tobacco',
  ]) {
    const t = performance.now()
    assert.ok(fn({ ...blank, q }).ids.length)
    times.push(Math.round(performance.now() - t))
  }
  console.log('Index ms', Math.round(built - start), 'query ms', times)
})
