import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
export const load = async (f) => JSON.parse(await readFile(f, 'utf8'))
export const digest = (x) => createHash('sha256').update(x).digest('hex')
export const normalize = (s) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
const unique = (a) => [...new Set(a)]
const today = () => Math.floor(Date.now() / 86400000)
async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Sillage/1.1 (https://github.com/jamesawrey-arch/sillage)' },
    signal: AbortSignal.timeout(25000),
    ...options,
  })
  if (!res.ok) throw Error(url + ' returned ' + res.status)
  return res
}
export async function pull(lock, daily) {
  const version = daily
    ? (
        await (
          await request('https://api.github.com/repos/Scento-com/perfume-dataset/commits/main')
        ).json()
      ).sha
    : lock.version
  assert.match(version, /^[0-9a-f]{40}$/)
  const get = async (f) =>
    (
      await request(
        'https://raw.githubusercontent.com/Scento-com/perfume-dataset/' + version + '/' + f,
      )
    ).text()
  const license = digest(await get('LICENSE'))
  assert.equal(license, lock.license, 'License changed, review required')
  const [raw, csv] = await Promise.all([get('perfumes.jsonl'), get('materials.csv')])
  const nextLock = { version, data: digest(raw), materials: digest(csv), license }
  if (version === lock.version) assert.deepEqual(nextLock, lock)
  return { version, raw, csv, nextLock }
}
export async function refreshEstimate(editorial) {
  // One exact edition per day. No inference from loose search results.
  const list = Object.values(editorial),
    item = list[today() % list.length]
  try {
    const { exact, perfume: p } = await (
      await request(
        'https://mcp.10ml.com/api/v1/perfumes/' + encodeURIComponent(item.id) + '?format=detailed',
      )
    ).json()
    assert(exact && ['id', 'house', 'name', 'concentration'].every((k) => p[k] === item[k]))
    assert([p.longevity, p.projection].every((n) => Number.isInteger(n) && n >= 1 && n <= 5))
    assert(
      Array.isArray(p.accords) &&
        p.accords.length &&
        p.accords.every((v) => typeof v === 'string' && v.length < 80),
    )
    Object.assign(item, { longevity: p.longevity, projection: p.projection, accords: p.accords })
  } catch (e) {
    console.warn('::warning::Retained last editorial profile. ' + e.message)
  }
}
export async function checkPhotos(photos, daily = false) {
  const entries = Object.values(photos)
  for (const x of entries) {
    assert(x.by && x.license && /^https:\/\//.test(x.source))
    assert.match(
      x.original,
      /^https:\/\/(images\.openbeautyfacts\.org\/images\/products|upload\.wikimedia\.org\/wikipedia\/commons|thumb\.wikimedia\.org\/wikipedia\/commons\/thumb)\//,
    )
    assert.equal(x.file, 'photos/' + x.hash.slice(0, 18) + '.jpg')
    const f = 'public/' + x.file
    let data = await readFile(f).catch((e) => {
      if (e.code !== 'ENOENT' || !daily) throw e
    })
    if (!data) {
      data = Buffer.from(await (await request(x.original)).arrayBuffer())
      assert.equal(digest(data), x.hash, 'Photograph changed, review required')
      await writeFile(f, data)
    }
    assert(
      data[0] === 255 && data[1] === 216 && data.length > 500 && digest(data) === x.hash,
      'Invalid image ' + x.file,
    )
  }
  if (daily) {
    // Local bytes are authoritative. Do not discard them if upstream expires.
    for (let i = 0; i < 4; i++) {
      const x = entries[(today() * 4 + i) % entries.length]
      try {
        const r = await request(x.original, { method: 'HEAD' })
        assert(r.headers.get('content-type')?.startsWith('image/'))
      } catch {
        console.warn('::warning::Check original for ' + x.source)
      }
      await new Promise((r) => setTimeout(r, 1100))
    }
  }
}
// Broad navigation groups, separate from house classifications and publisher vocabulary.
const groups = {
  'White Bloom': 'White floral',
  'Petal Garden': 'Floral',
  'Spice Route': 'Spicy',
  'Orchard Fruit': 'Fruity',
  'Wood & Root': 'Woody',
  'Green Leaf': 'Green',
  'Velvet Sweet': 'Sweet',
  'Sunlit Citrus': 'Citrus',
  'Powder Veil': 'Powdery',
  'Skin Musk': 'Musky',
  'Salt & Mineral': 'Mineral',
  'Amber & Resin': 'Amber',
  'Smoke & Leather': 'Smoky / leather',
  'Oud Court': 'Oud',
}
export function enrich({ items, dictionary, version, photos, reviewed, editorial }) {
  const redirects = {
    'le-labo-noir-29': 'le-labo-the-noir-29',
    'afnan-supremacy-collectors-edition-2': 'afnan-supremacy-collectors-edition',
  }
  for (const [old, id] of Object.entries(redirects)) {
    const i = items.findIndex((p) => p.id === old)
    if (i < 0) continue
    const p = items.find((x) => x.id === id),
      q = items[i]
    assert(
      p.url === q.url &&
        p.concentration === q.concentration &&
        p.brand === q.brand &&
        JSON.stringify(p.notes) === JSON.stringify(q.notes),
      'Recheck alias ' + old,
    )
    p.aliases = [q.name]
    items.splice(i, 1)
  }
  const index = new Map(items.map((p) => [p.id, p]))
  for (const p of items) {
    if (p.provider === 'Scento') {
      p.sourceFamily = p.family
      p.sourceSecondary = p.secondary
      p.family = groups[p.family] || p.family
      p.secondary = groups[p.secondary] || p.secondary
    }
  }
  for (const [id, { composition, ...fields }] of Object.entries(reviewed)) {
    let p = index.get(id)
    if (!p) {
      assert(fields.name && fields.brand && composition, 'Missing source for ' + id)
      p = {
        id,
        url: fields.brandUrl,
        provider: 'House',
        family: '',
        seasons: [],
        times: [],
        traits: [],
        perfumers: [],
      }
      items.push(p)
      index.set(id, p)
    } else if (fields.brand) throw Error('Review newly overlapping ID ' + id)
    if (fields.family) delete p.secondary
    Object.assign(p, fields)
    if (composition) {
      const [top = [], heart = [], base = [], extra = []] = composition
      Object.assign(p, { top, heart, base, notes: [...top, ...heart, ...base, ...extra] })
    }
  }
  for (const [id, e] of Object.entries(editorial)) {
    const p = index.get(id)
    assert(
      p &&
        p.brand === e.house &&
        p.concentration ===
          ({ EDP: 'Eau de Parfum', EDT: 'Eau de Toilette' }[e.concentration] || e.concentration),
      'Check editorial edition ' + id,
    )
    p.editorial = e.id
    for (const key of ['year', 'gender', 'accords', 'longevity', 'projection', 'perfumers'])
      if ((!p[key] || p[key].length === 0) && e[key]) p[key] = e[key]
  }
  const noteImages = {}
  for (const [name, x] of Object.entries(photos)) {
    if (x.type === 'bottle') {
      const p = index.get(name)
      assert(p?.concentration, 'Check photo match ' + name)
      p.image = x.file
      p.photoSource = x.source
    } else noteImages[name.toLowerCase()] = x.file
  }
  const seen = new Set(dictionary.map((t) => t.name))
  for (const p of items) {
    for (const layer of ['top', 'heart', 'base']) p[layer] = unique(p[layer])
    p.notes = unique([...p.top, ...p.heart, ...p.base, ...p.notes])
    for (const name of p.notes)
      if (!seen.has(name)) {
        dictionary.push({ name, tags: [], aliases: [] })
        seen.add(name)
      }
  }
  const catalog = {
    redirects,
    source: 'Scento',
    version,
    items,
    dictionary,
    noteImages,
    photoRevision: digest(JSON.stringify(photos)),
  }
  return { ...catalog, revision: digest(JSON.stringify(catalog)).slice(0, 16) }
}
export function verify(candidate, previous) {
  const ids = new Map(),
    editions = new Set(),
    labels = new Set(candidate.dictionary.map((x) => x.name))
  for (const p of candidate.items) {
    assert.match(p.id, /^[a-z0-9][a-z0-9._-]{0,240}$/i)
    assert(
      !ids.has(p.id) && p.name.trim() && p.brand.trim() && p.notes.length,
      'Invalid or duplicate ' + p.id,
    )
    ids.set(p.id, p)
    const edition = [p.brand, p.name, p.concentration || '', p.edition || '']
      .map(normalize)
      .join('/')
    assert(!editions.has(edition), 'Review duplicate ' + edition)
    editions.add(edition)
    for (const key of [
      'url',
      'brandUrl',
      'noteUrl',
      'releaseUrl',
      'recordUrl',
      'credit',
      'photoSource',
    ])
      if (p[key]) assert.equal(new URL(p[key]).protocol, 'https:')
    for (const k of ['notes', 'top', 'heart', 'base', 'perfumers', 'traits', 'seasons', 'times']) {
      assert(
        Array.isArray(p[k]) && p[k].every((s) => typeof s === 'string' && s.trim().length > 0),
        p.id + ' ' + k,
      )
    }
    for (const n of [...p.top, ...p.heart, ...p.base, ...p.notes])
      assert(labels.has(n) && p.notes.includes(n))
    if (p.year != null)
      assert(Number.isInteger(p.year) && p.year > 0 && p.year <= new Date().getUTCFullYear())
    if (p.release)
      assert(Date.parse(p.release) <= Date.now() && p.release.startsWith(String(p.year)))
    assert(Boolean(p.image) === Boolean(p.photoSource))
    for (const k of ['rating', 'longevity', 'projection', 'sillage'])
      if (p[k] != null) assert(Number.isFinite(p[k]) && p[k] > 0 && p[k] <= 5)
  }
  for (const old of previous.items) {
    const p = ids.get(candidate.redirects[old.id] || old.id)
    assert(p, 'Missing saved ID ' + old.id)
    if (!previous.revision) continue // Initial migration from 1.0, which did not store a revision.
    assert(
      p.name === old.name &&
        p.brand === old.brand &&
        (!old.concentration || old.concentration === p.concentration),
      'Edition drift ' + p.id,
    )
    for (const k of ['notes', 'top', 'heart', 'base', 'perfumers', 'times', 'traits', 'seasons'])
      assert(p[k].length >= new Set(old[k]).size, 'Loss of ' + k + ' on ' + p.id)
    for (const k of ['year', 'image', 'family', 'longevity', 'projection', 'rating', 'gender'])
      assert(!old[k] || p[k], 'Lost ' + k + ' on ' + p.id)
  }
  if (previous.revision)
    for (const x of previous.dictionary) assert(labels.has(x.name), 'Missing note ' + x.name)
  for (const [a, b] of Object.entries(previous.redirects || {}))
    assert.equal(candidate.redirects[a], b, 'Lost alias ' + a)
  for (const key of Object.keys(previous.noteImages || {}))
    assert(candidate.noteImages[key], 'Lost image ' + key)
}
