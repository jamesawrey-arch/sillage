import { writeFile } from 'node:fs/promises'
import { load } from './quality.mjs'
const file = process.argv[2] || 'public/catalog.json'
const c = await load(file)
const rows = c.items
const count = (fn) => rows.filter(fn).length
const missing = rows
  .map((p) => ({
    id: p.id,
    missing: [
      'image',
      'year',
      'concentration',
      'perfumers',
      'top',
      'heart',
      'base',
      'rating',
      'longevity',
      'projection',
      'sillage',
    ].filter((key) => (Array.isArray(p[key]) ? !p[key].length : !p[key])),
    url: p.brandUrl || p.url,
  }))
  .filter((row) => row.missing.length)
const byUrl = Object.groupBy(rows, (p) => p.url)
const summary = {
  records: rows.length,
  ids: new Set(rows.map((p) => p.id)).size,
  brands: new Set(rows.map((p) => p.brand)).size,
  notes: new Set(rows.flatMap((p) => p.notes)).size,
  latestYear: Math.max(...rows.map((p) => p.year || 0)),
  latestDated: rows.filter((p) => p.release).sort((a, b) => b.release.localeCompare(a.release))[0]
    ?.name,
  year2026: count((p) => p.year === 2026),
  knownYear: count((p) => p.year),
  perfumers: count((p) => p.perfumers.length),
  concentration: count((p) => p.concentration),
  photos: count((p) => p.image && p.photoSource),
  photographedNotes: Object.keys(c.noteImages || {}).length,
  complete: count((p) => p.top.length && p.heart.length && p.base.length),
  allPlaced: count(
    (p) =>
      p.top.length &&
      p.heart.length &&
      p.base.length &&
      p.notes.every((n) => [...p.top, ...p.heart, ...p.base].includes(n)),
  ),
  flat: count((p) => !p.top.length && !p.heart.length && !p.base.length),
  ratings: count((p) => p.rating),
  reviews: count((p) => p.reviews),
  estimates: count((p) => p.longevity || p.projection || p.sillage),
  sillage: count((p) => p.sillage),
  identifiersRedirected: Object.keys(c.redirects || {}).length,
  sharedLinks: Object.values(byUrl)
    .filter((ps) => ps.length > 1)
    .map((ps) => ps.map((p) => p.id)),
}
console.log(JSON.stringify(summary, null, 2))
if (process.argv[3])
  await writeFile(process.argv[3], JSON.stringify({ summary, missing }, null, 2) + '\n')
