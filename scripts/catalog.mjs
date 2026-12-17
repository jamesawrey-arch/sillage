import { createHash } from 'node:crypto'
import { writeFile, mkdir } from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
const version = '086769ecf1add770ea6646bd4d88d39f0e7cddeb'
async function read(file, hash) {
  const response = await fetch(
    'https://raw.githubusercontent.com/Scento-com/perfume-dataset/' + version + '/' + file,
  )
  if (!response.ok) throw new Error(response.statusText)
  const data = await response.text()
  if (createHash('sha256').update(data).digest('hex') !== hash)
    throw new Error('Unreviewed content: ' + file)
  return data
}
const raw = await read(
  'perfumes.jsonl',
  '695d9e7b5a61bb482ab84e04ae82806ca684bd26fab95b2c8e2931b6d561dfe2',
)
const materials = parse(
  await read('materials.csv', '9b342c803f0b370e96106a4dff0ae56f1f5340bdc82c6e32d180473a9f31764c'),
  { columns: true },
)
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
  art: 'herod',
  year: 2012,
  perfumers: ['Olivier Pescheux'],
  heart: ['Tobacco', 'Incense', 'Cistus', 'Osmanthus'],
  brandUrl: 'https://us.parfums-de-marly.com/products/herod',
  credit: 'https://osmetheca.be/en/perfumes/herod.html',
})
herod.notes = [...herod.top, ...herod.heart, ...herod.base]
const tom = items.find((i) => i.id === 'tom-ford-tobacco-vanille')
Object.assign(tom, {
  art: 'vanille',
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
    art: 'naxos',
  })
for (const name of ['Cistus', 'Incense from Oman', 'Cashmere']) {
  if (!dictionary.some((i) => i.name === name))
    dictionary.push({ name, tags: [name === 'Cashmere' ? 'Woody' : 'Resinous'], aliases: [] })
}
if (new Set(items.map((i) => i.id)).size !== items.length) throw Error('Repeated id')
await mkdir('public', { recursive: true })
await writeFile(
  'public/catalog.json',
  JSON.stringify({ source: 'Scento', version, items, dictionary }),
)
console.log(items.length, 'fragrances,', dictionary.length, 'note labels')
