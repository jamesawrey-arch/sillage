import { writeFile, rename } from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
import { enrich, verify, load, checkPhotos, pull, refreshEstimate } from './quality.mjs'
const previous = await load('public/catalog.json')
const daily = process.argv.includes('--daily')
const lock = await load('catalog/source.json')
const { version, raw, csv, nextLock } = await pull(lock, daily)
const materials = parse(csv, { columns: true })
const groups = {
  'Aromatic herb': 'Aromatic',
  Wood: 'Woody',
  'Marine & mineral': 'Aquatic',
  'White floral': 'Floral',
  Spice: 'Spicy',
  Fruit: 'Fruity',
  'Resin & incense': 'Resinous',
  'Earth & moss': 'Earthy',
  Oud: 'Woody',
}
const dictionary = materials.map(({ name, material_family: g, aliases }) => {
  const group =
    g === 'Smoke & leather'
      ? /leather|suede|animal|castoreum/i.test(name)
        ? 'Leather'
        : 'Smoky'
      : groups[g] || g
  const tags = [group]
  if (
    /vanilla|sugar|honey|caramel|candy|marshmallow|chocolate|praline|syrup|tonka|cotton candy/i.test(
      name,
    )
  )
    tags.push('Sweet')
  return { name, tags, aliases: aliases.split('; ').filter(Boolean) }
})
const concentration = {
  'eau-de-parfum': 'Eau de Parfum',
  'eau-de-toilette': 'Eau de Toilette',
  extrait: 'Extrait',
  parfum: 'Parfum',
  'eau-de-cologne': 'Eau de Cologne',
  elixir: 'Elixir',
}
const items = raw
  .trim()
  .split('\n')
  .map((line) => {
    const x = JSON.parse(line)
    const row = {
      id: x.id,
      name: x.name,
      brand: x.house,
      year: x.year,
      perfumers: x.perfumers,
      concentration: concentration[x.concentration],
      family: x.family,
      secondary: x.secondary_family,
      traits: x.character,
      notes: x.notes,
      top: x.top_notes,
      heart: x.heart_notes,
      base: x.base_notes,
      seasons: x.seasons,
      times: x.times_of_day,
      rank: x.popularity_rank,
      url: x.url,
      provider: 'Scento',
    }
    if (
      !row.id ||
      !row.brand ||
      !row.name ||
      !row.notes?.length ||
      !row.url.startsWith('https://www.scento.com/')
    )
      throw new Error('Unexpected source record ' + x.id)
    return row
  })
// Overrides are scoped to one edition. Keep the original record link for comparison.
const herod = items.find((i) => i.id === 'parfums-de-marly-herod')
Object.assign(herod, {
  year: 2012,
  perfumers: ['Olivier Pescheux'],
  heart: ['Tobacco', 'Incense', 'Cistus', 'Osmanthus'],
  brandUrl: 'https://us.parfums-de-marly.com/products/herod',
  credit: 'https://osmetheca.be/en/perfumes/herod.html',
})
herod.notes = [...herod.top, ...herod.heart, ...herod.base]
const tom = items.find((i) => i.id === 'tom-ford-tobacco-vanille')
Object.assign(tom, {
  notes: [...new Set([...tom.notes, 'Vanilla'])],
  brandUrl: 'https://www.tomfordbeauty.com/products/tobacco-vanille-eau-de-parfum',
})
const top = ['Lemon', 'Bergamot', 'Lavender', 'Incense from Oman'],
  heart = ['Jasmine Sambac', 'Honey', 'Cinnamon', 'Cashmere'],
  base = ['Vanilla', 'Tobacco', 'Tonka Bean']
const url = 'https://www.xerjoff.com/products/naxos-eau-de-parfum'
if (!items.some((i) => i.name === 'Naxos' && i.brand === 'Xerjoff'))
  items.push({
    id: 'xerjoff-naxos',
    name: 'Naxos',
    brand: 'Xerjoff',
    concentration: 'Eau de Parfum',
    family: 'Aromatic, spicy',
    perfumers: [],
    traits: [],
    notes: [...top, ...heart, ...base],
    top,
    heart,
    base,
    seasons: [],
    times: [],
    provider: 'Xerjoff',
    url,
    brandUrl: url,
  })
for (const name of ['Cistus', 'Incense from Oman', 'Cashmere']) {
  if (!dictionary.some((i) => i.name === name))
    dictionary.push({ name, tags: [name === 'Cashmere' ? 'Woody' : 'Resinous'], aliases: [] })
}
if (new Set(items.map((i) => i.id)).size !== items.length) throw Error('Repeated id')

const photos = await load('catalog/photos.json')
await checkPhotos(photos, daily)
const reviewed = await load('catalog/reviewed.json')
const editorial = await load('catalog/editorial.json')
if (daily) await refreshEstimate(editorial)
const candidate = enrich({ items, dictionary, version, photos, reviewed, editorial })
verify(candidate, previous)
const save = async (path, data, spaces = 2) => {
  const text = JSON.stringify(data, null, spaces) + (spaces ? '\n' : '')
  await writeFile(path + '.tmp', text)
  await rename(path + '.tmp', path)
}
if (candidate.revision !== previous.revision) {
  // A candidate date is displayed only by the deployed artifact. A check alone never advances it.
  candidate.updated = new Date().toISOString()
  await save('catalog/source.json', nextLock)
  await save('catalog/editorial.json', editorial)
  await save('public/catalog.json', candidate, 0)
  console.log('Validated release candidate', candidate.revision)
} else console.log('No catalog changes')
console.log(items.length, 'records', dictionary.length, 'terms')
