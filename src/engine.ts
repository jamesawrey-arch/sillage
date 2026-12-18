export type Layer = 'notes' | 'top' | 'heart' | 'base'
export type Tag = { name: string; tags: string[]; aliases: string[] }
export type Perfume = {
  id: string
  name: string
  brand: string
  provider: '10ML' | 'Scento' | 'Xerjoff' | 'House'
  url: string
  edition?: string
  aliases?: string[]
  editorial?: string
  sourceFamily?: string
  sourceSecondary?: string
  recordUrl?: string
  releaseUrl?: string
  noteUrl?: string
  release?: string
  photoSource?: string
  ratings?: number
  accordStrengths?: Record<string, number>
  brandUrl?: string
  credit?: string
  image?: string
  family: string
  secondary?: string
  concentration?: string
  year?: number
  gender?: string
  perfumers: string[]
  top: string[]
  heart: string[]
  base: string[]
  notes: string[]
  traits: string[]
  accords?: string[]
  times: string[]
  seasons: string[]
  rank?: number
  rating?: number
  reviews?: number
  longevity?: number
  projection?: number
  sillage?: number
}
export type Catalog = {
  revision: string
  updated: string
  noteImages: Record<string, string>
  redirects: Record<string, string>
  items: Perfume[]
  dictionary: Tag[]
}
export type Chip = {
  key: Layer | 'brand' | 'family' | 'accord' | 'text'
  value: string
  exclude?: boolean
}
export const blank = { q: '', chips: [] as Chip[], any: false, sort: 'Best match' }
export type Filters = typeof blank
export const layerNames = { notes: 'All notes', top: 'Top', heart: 'Heart', base: 'Base' }
export const layers = Object.keys(layerNames) as Layer[]
export const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
export const label = (s: string) => s.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())
export const values = (p: Perfume) => [...new Set([...p.notes, ...p.top, ...p.heart, ...p.base])]
export const additional = (p: Perfume) =>
  values(p).filter((n) => ![...p.top, ...p.heart, ...p.base].includes(n))
export function noteGroups(p: Perfume) {
  const rows = (['top', 'heart', 'base'] as const)
    .filter((k) => p[k].length)
    .map((k) => ({ title: layerNames[k] + ' Notes', notes: [...new Set(p[k])] }))
  const extra = additional(p)
  if (extra.length)
    rows.push({ title: rows.length ? 'Additional Notes' : 'Fragrance Notes', notes: extra })
  return rows
}
const houseNames: Record<string, string[]> = {
  'Dolce&Gabbana': ['D&G', 'Dolce and Gabbana', 'DG'],
  'Yves Saint Laurent': ['YSL'],
  'Maison Francis Kurkdjian': ['MFK'],
  'Jean Paul Gaultier': ['JPG'],
  'Parfums de Marly': ['PDM'],
  'Louis Vuitton': ['LV'],
  Dior: ['Christian Dior'],
  Rabanne: ['Paco Rabanne'],
  'Initio Parfums Prives': ['Initio'],
  'Giorgio Armani': ['Armani'],
  'Tom Ford': ['TF'],
}
const codes: Record<string, string> = {
  'Eau de Toilette': 'EDT',
  'Eau de Parfum': 'EDP',
  'Eau de Cologne': 'EDC',
  Extrait: 'Extrait de Parfum',
}
export const isNote = (c: Chip) => layers.includes(c.key as Layer)
export const same = (a: Chip, b: Chip) => a.key === b.key && norm(a.value) === norm(b.value)
export const sorts = {
  'Most popular': 'rank',
  'Newest releases': 'year',
  'Highest rated': 'rating',
  'Longest lasting': 'longevity',
  'Strongest projection': 'projection',
} as const
export function sortList(items: Perfume[], sort: string) {
  if (sort === 'Alphabetical') items.sort((a, b) => a.name.localeCompare(b.name))
  const key = sorts[sort as keyof typeof sorts]
  if (key)
    items.sort((a, b) =>
      key === 'rank'
        ? (a.rank ?? Infinity) - (b.rank ?? Infinity)
        : (b[key] ?? -1) - (a[key] ?? -1),
    )
  return items
}
const unique = <T>(a: T[]) => [...new Set(a)]
// Adjacent transpositions and a missing, extra or substituted letter.
function close(a: string, b: string) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length !== b.length)
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  )
}
export type Match = { ids: string[]; suggestions: Chip[]; parsed: Chip[]; corrections: string[] }
export function createIndex({ items, dictionary }: Catalog) {
  const byTerm = new Map<string, Set<number>>(),
    vocabulary = new Map<string, { type: Chip; word: string }>()
  const names = new Map<string, Chip>(),
    aliases = new Map<string, Chip>()
  function put(k: string, v: string, i: number) {
    const id = k + ':' + v
    if (!byTerm.has(id)) byTerm.set(id, new Set())
    byTerm.get(id)!.add(i)
  }
  function add(i: number, key: Chip['key'], value: string) {
    const v = norm(value)
    if (!v) return
    put(key, v, i)
    if (['notes', 'text', 'brand', 'family', 'accord'].includes(key)) {
      const type = { key, value }
      vocabulary.set(key + ':' + v, { type, word: v })
      if (!names.has(v) || key === 'notes' || (key === 'brand' && names.get(v)!.key !== 'notes'))
        names.set(v, type)
      put('all', v, i)
      for (const w of v.split(' ')) put('word', w, i)
    }
  }
  const titles = items.map((p, i) => {
    add(i, 'text', p.name)
    add(i, 'brand', p.brand)
    for (const alias of houseNames[p.brand] || []) {
      aliases.set(norm(alias), { key: 'brand', value: p.brand })
      for (const w of norm(alias).split(' ')) put('word', w, i)
    }
    for (const alias of p.aliases || []) add(i, 'text', alias)
    if (p.concentration) {
      for (const w of norm(p.concentration).split(' ')) put('word', w, i)
      if (codes[p.concentration]) put('word', norm(codes[p.concentration]), i)
    }
    if (p.sourceFamily) add(i, 'family', p.sourceFamily)
    if (p.sourceSecondary) add(i, 'family', p.sourceSecondary)
    add(i, 'family', p.family)
    if (p.secondary) add(i, 'family', p.secondary)
    for (const k of layers) for (const n of k === 'notes' ? values(p) : p[k]) add(i, k, n)
    for (const a of [...(p.accords || []), ...p.traits]) add(i, 'accord', a)
    return norm(p.brand + ' ' + p.name)
  })
  for (const tag of dictionary)
    for (const a of tag.aliases)
      if (byTerm.has('notes:' + norm(tag.name)) && !names.has(norm(a)))
        aliases.set(norm(a), { key: 'notes', value: tag.name })
  const vocab = [...vocabulary.values()],
    words = [...byTerm.keys()].filter((k) => k.startsWith('word:')).map((k) => k.slice(5))
  const exact = (k: string, s: string) => byTerm.get(k + ':' + s) || new Set<number>()
  function classify(raw: string): Chip {
    const q = norm(raw),
      hit = names.get(q) || aliases.get(q)
    if (hit) return hit
    const typo =
      vocab.find((t) => close(q, t.word) && t.type.key === 'notes') ||
      vocab.find((t) => close(q, t.word))
    return typo?.type || { key: 'text', value: raw.trim() }
  }
  function find(c: Chip) {
    const s = norm(c.value)
    if (c.key !== 'text') return exact(c.key, s)
    if (byTerm.has('text:' + s)) return exact('text', s)
    const parts = s.split(' ').map((w) => {
      if (['y', 'edp', 'edt', 'edc', 'elixir', 'parfum'].includes(w)) return exact('word', w)
      const terms = words.filter((v) => v.includes(w))
      const pool = terms.length ? terms : words.filter((v) => close(w, v))
      return new Set(pool.flatMap((v) => [...exact('word', v)]))
    })
    const hits = [...parts[0]].filter((i) => parts.every((a) => a.has(i)))
    const edition = /\b(edt|edp|edc|parfum|elixir)$/.test(s)
      ? hits.filter((i) => titleRank(items[i], s))
      : []
    return new Set(edition.length ? edition : hits)
  }
  const titleRank = (p: Perfume, phrase: string) => {
    if (
      p.aliases?.some(
        (alias) => norm(alias + ' ' + (codes[p.concentration || ''] || '')) === phrase,
      )
    )
      return 1000
    if (!phrase) return 0
    const edition = norm(p.concentration || '')
    const name = norm(p.name)
    const base = edition && name.endsWith(' ' + edition) ? name.slice(0, -edition.length - 1) : name
    const labels = [
      name,
      base + ' ' + edition,
      base + ' ' + norm(codes[p.concentration || ''] || ''),
    ]
    return [p.brand, ...(houseNames[p.brand] || []), ''].some((b) =>
      labels.some((n) => (norm(b) + ' ' + n).trim() === phrase),
    )
      ? 1000
      : 0
  }
  return (f: Filters): Match => {
    const q = f.q
      .split(/[+,]/)
      .map((t) => t.trim())
      .filter((t) => norm(t))
    const extra = q.map(classify),
      parsed = [...f.chips, ...extra]
    const corrections = extra.flatMap((c, i) => (norm(c.value) === norm(q[i]) ? [] : [c.value]))
    const last = norm(q.at(-1) || '')
    const suggestions = last
      ? unique([
          ...(aliases.has(last) ? [aliases.get(last)!] : []),
          ...vocab
            .map((t) => ({
              c: t.type,
              r:
                t.word === last
                  ? 0
                  : t.word.startsWith(last)
                    ? 1
                    : t.word.includes(last)
                      ? 2
                      : close(last, t.word)
                        ? 3
                        : 99,
            }))
            .filter((t) => t.r < 99)
            .sort((a, b) => a.r - b.r || a.c.value.length - b.c.value.length)
            .map((t) => t.c),
        ])
          .filter((c) => !f.chips.some((x) => same(c, x)))
          .slice(0, 6)
      : []
    const required = parsed.filter((t) => !t.exclude && !isNote(t)).map(find)
    const notes = parsed.filter((t) => !t.exclude && isNote(t)).map(find)
    const avoid = parsed.filter((t) => t.exclude).map(find)
    const pools = [
      ...required,
      ...(f.any && notes.length ? [new Set(notes.flatMap((a) => [...a]))] : notes),
    ].sort((a, b) => a.size - b.size)
    const candidates = pools.length ? [...pools[0]] : items.map((_, i) => i)
    const phrase = norm(f.q),
      matched = candidates.filter(
        (i) => pools.every((p) => p.has(i)) && !avoid.some((p) => p.has(i)),
      )
    if (f.sort === 'Best match' && parsed.length) {
      // Among equal note matches prefer brand-checked entries with known layers.
      const sc = (i: number) =>
        titleRank(items[i], phrase) +
        (phrase && titles[i].includes(phrase) ? 500 : 0) +
        notes.filter((a) => a.has(i)).length * 100 +
        (items[i].brandUrl ? 10 : 0) +
        (items[i].top.length ? 1 : 0) +
        (items[i].rank ? 1 / items[i].rank! : 0)
      const ranks = new Map(matched.map((i) => [i, sc(i)]))
      matched.sort((a, b) => ranks.get(b)! - ranks.get(a)!)
    }
    return {
      ids: sortList(
        matched.map((i) => items[i]),
        f.sort,
      ).map((p) => p.id),
      suggestions,
      parsed,
      corrections,
    }
  }
}
export const statuses = [
  'Favorite',
  'Currently own',
  'Wishlist',
  'Want to sample',
  'Previously owned',
]
export type Entry = { lists: string[]; rating: number; memo: string }
export type Shelf = Record<string, Entry>
export const empty: Entry = { lists: [], rating: 0, memo: '' }
export function profile(items: Perfume[], shelf: Shelf) {
  const weights = new Map<string, number>()
  for (const p of items) {
    const entry = shelf[p.id]
    if (!entry) continue
    const strength =
      Number(entry.lists.includes('Favorite')) + (entry.rating ? (entry.rating - 3) / 2 : 0)
    for (const n of values(p)) weights.set(n, (weights.get(n) || 0) + strength)
  }
  return weights
}
function dice(a: string[], b: string[]) {
  if (!a.length || !b.length) return null
  return (2 * a.filter((n) => b.includes(n)).length) / (a.length + b.length)
}
export function similar(source: Perfume, items: Perfume[], prefs = new Map<string, number>()) {
  const notes = values(source),
    placed = (p: Perfume) => layers.slice(1).flatMap((k) => p[k].map((n) => k + ':' + n)),
    a = placed(source)
  return items
    .flatMap((p) => {
      if (
        p.id === source.id ||
        (p.brand === source.brand &&
          p.name === source.name &&
          p.concentration === source.concentration)
      )
        return []
      const b = values(p),
        shared = notes.filter((n) => b.includes(n))
      if (!shared.length) return []
      const family = !!p.family && p.family === source.family
      const scores: [number, number | null][] = [
        [50, dice(notes, b)],
        [18, dice(a, placed(p))],
        [12, dice(source.accords || [], p.accords || [])],
        [12, p.family && source.family ? Number(family) : null],
        [
          5,
          p.concentration && source.concentration
            ? Number(p.concentration === source.concentration)
            : null,
        ],
        [3, dice(source.traits, p.traits)],
      ]
      const base =
        scores.reduce((v, [w, x]) => v + w * (x || 0), 0) /
        scores.reduce((v, [w, x]) => v + (x === null ? 0 : w), 0)
      const adjust = Math.tanh(b.reduce((v, n) => v + (prefs.get(n) || 0), 0) / b.length) * 0.06
      return [
        { p, shared, family, score: Math.min(100, Math.max(0, Math.round(100 * (base + adjust)))) },
      ]
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
}
