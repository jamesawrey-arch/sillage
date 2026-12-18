import {
  type Chip,
  type Entry,
  type Perfume,
  type Shelf,
  isNote,
  label,
  norm,
  statuses,
  values,
} from './engine.ts'
export type State = { shelf: Shelf; recent: string[]; compare: string[]; saved: Perfume[] }
export const initial: State = { shelf: {}, recent: [], compare: [], saved: [] }
let db: IDBDatabase
// WebKit can abort an in-flight IndexedDB transaction on immediate reload.
// Hold a temporary, tab-local copy until the corresponding commit completes.
const journal = 'sillage:pending:v1'
let sequence = 0
export async function openLibrary(): Promise<State> {
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('sillage-library', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('personal')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  const stored = await new Promise<State>((resolve, reject) => {
    const req = db.transaction('personal').objectStore('personal').get('v1')
    req.onsuccess = () => resolve(req.result ?? initial)
    req.onerror = () => reject(req.error)
  })
  let pending: State | undefined
  try {
    const raw = sessionStorage.getItem(journal)
    if (raw) {
      const { state, time } = JSON.parse(raw)
      if (
        Date.now() - time < 60000 &&
        state?.shelf &&
        Array.isArray(state.saved) &&
        Array.isArray(state.recent) &&
        Array.isArray(state.compare)
      )
        pending = state
      else sessionStorage.removeItem(journal)
    }
  } catch {
    /* IndexedDB works independently of the optional journal. */
  }
  if (pending) {
    await persist(pending)
    return pending
  }
  return stored
}
export function persist(state: State) {
  const write = ++sequence
  try {
    sessionStorage.removeItem(journal)
    sessionStorage.setItem(journal, JSON.stringify({ time: Date.now(), state }))
  } catch {
    /* Large collections can exceed the journal quota. */
  }
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('personal', 'readwrite')
    tx.objectStore('personal').put(state, 'v1')
    tx.oncomplete = () => {
      try {
        if (sequence === write) sessionStorage.removeItem(journal)
      } catch {}
      resolve()
    }
    tx.onabort = () => reject(tx.error)
    tx.commit?.()
  })
}
export const backup = (s: State) =>
  JSON.stringify(
    {
      app: 'Sillage',
      version: 1,
      created: new Date().toISOString(),
      shelf: s.shelf,
      saved: s.saved.filter((p) => s.shelf[p.id]),
    },
    null,
    2,
  )
function strings(a: unknown): string[] {
  return Array.isArray(a)
    ? a
        .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 240)
        .slice(0, 200)
    : []
}
function clean(s: unknown) {
  return typeof s === 'string' ? s.slice(0, 240) : ''
}
const level = (x: unknown) => (typeof x === 'number' && x >= 1 && x <= 5 ? x : undefined)
const allowed = /^[a-z0-9][a-z0-9._:-]{0,250}$/i
function onlineRow(raw: Record<string, unknown>): Perfume {
  const x = raw as Record<string, any>
  const id = clean(x.id)
  if (!allowed.test(id) || !clean(x.house) || !clean(x.name))
    throw Error('The source returned an incomplete record.')
  const concentration = clean(x.concentration)
  const p: Perfume = {
    id: '10ml:' + id,
    provider: '10ML',
    brand: clean(x.house),
    name: clean(x.name),
    family: clean(x.family),
    url: 'https://mcp.10ml.com/api/v1/perfumes/' + encodeURIComponent(id) + '?format=detailed',
    concentration:
      (
        { EDT: 'Eau de Toilette', EDP: 'Eau de Parfum', EDC: 'Eau de Cologne' } as Record<
          string,
          string
        >
      )[concentration] || concentration,
    year: Number.isInteger(x.year) ? x.year : undefined,
    gender: clean(x.gender),
    perfumers: strings(x.perfumers),
    traits: strings(x.styles),
    accords: strings(x.accords),
    notes: strings(x.key_notes).map(label),
    top: strings(x.pyramid?.top).map(label),
    heart: strings(x.pyramid?.heart).map(label),
    base: strings(x.pyramid?.base).map(label),
    times: strings(x.occasions),
    seasons: strings(x.seasons),
    projection: level(x.projection),
    longevity: level(x.longevity),
  }
  for (const layer of ['top', 'heart', 'base'] as const) p[layer] = [...new Set(p[layer])]
  p.notes = values(p)
  return p
}
export function restore(text: string, current: State): State {
  const obj = JSON.parse(text)
  const invalid = () => {
    throw Error('Invalid Sillage backup. Nothing changed.')
  }
  if (
    obj?.app !== 'Sillage' ||
    obj.version !== 1 ||
    !obj.shelf ||
    typeof obj.shelf !== 'object' ||
    Array.isArray(obj.shelf) ||
    !Array.isArray(obj.saved)
  )
    invalid()
  const incoming: Shelf = {}
  for (const [id, raw] of Object.entries(obj.shelf)) {
    const e = raw as Entry
    if (
      !allowed.test(id) ||
      id in Object.prototype ||
      !Array.isArray(e?.lists) ||
      !e.lists.every((x) => statuses.includes(x)) ||
      typeof e.memo !== 'string' ||
      e.memo.length > 25000 ||
      !Number.isInteger(e.rating) ||
      e.rating < 0 ||
      e.rating > 5
    )
      invalid()
    incoming[id] = { lists: [...new Set(e.lists)], rating: e.rating, memo: e.memo }
  }
  const saved = new Map(current.saved.map((p) => [p.id, p]))
  for (const p of obj.saved) {
    if (typeof p?.id !== 'string' || !p.id.startsWith('10ml:') || !incoming[p.id]) invalid()
    for (const k of [
      'notes',
      'top',
      'heart',
      'base',
      'perfumers',
      'traits',
      'seasons',
      'times',
      'accords',
    ])
      if (!Array.isArray(p[k]) || strings(p[k]).length !== p[k].length) invalid()
    const parsed = onlineRow({
      ...p,
      house: p.brand,
      id: p.id.slice(5),
      key_notes: p.notes,
      pyramid: p,
      styles: p.traits,
      occasions: p.times,
    })
    saved.set(parsed.id, parsed)
  }
  for (const id of Object.keys(incoming)) if (id.startsWith('10ml:') && !saved.has(id)) invalid()
  return { ...current, saved: [...saved.values()], shelf: { ...current.shelf, ...incoming } }
}
export const tenURL = 'https://10ml.com/perfume-api'
export type Online = { items: Perfume[]; next: (string | null)[]; total?: number; partial: boolean }
export async function online(
  chips: Chip[],
  any: boolean,
  signal: AbortSignal,
  previous?: Online,
): Promise<Online> {
  const notes = chips.filter((c) => isNote(c) && !c.exclude)
  const include = any && notes.length ? notes.map((c) => [c]) : [notes]
  if (include.length > 6)
    throw Error('Use up to six notes for an online Any search. On-device search has no limit.')
  const rows = new Map(previous?.items.map((p) => [p.id, p]))
  const next: (string | null)[] = []
  let total = previous?.total
  let partial = !!previous?.partial || include.length > 1 || notes.some((c) => c.key !== 'notes')
  for (const [i, group] of include.entries()) {
    const cursor = previous?.next[i]
    if (cursor === null) {
      next.push(null)
      continue
    }
    const params = new URLSearchParams({ format: 'detailed', limit: '20' })
    for (const [param, a] of Object.entries({
      q: chips.filter((c) => c.key === 'text'),
      house: chips.filter((c) => c.key === 'brand'),
      family: chips.filter((c) => c.key === 'family'),
      accords: chips.filter((c) => c.key === 'accord'),
      notes_include: group,
      notes_exclude: chips.filter((c) => c.exclude),
    })) {
      if (a.length) params.set(param, a.map((t) => t.value).join(param === 'q' ? ' ' : ','))
    }
    if (cursor) params.set('cursor', cursor)
    const r = await fetch('https://mcp.10ml.com/api/v1/perfumes?' + params, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
    if (!r.ok) throw Error('10ML is unavailable (' + r.status + '). Try on-device search.')
    const data = await r.json()
    if (!Array.isArray(data.results)) throw Error('10ML returned an unexpected response.')
    if (data.relaxed) {
      partial = true
      next.push(null)
      continue
    }
    total = data.total
    for (const raw of data.results) {
      const p = onlineRow(raw)
      const has = (list: string[], c: Chip) => list.some((n) => norm(n) === norm(c.value))
      if (
        !group.every((c) => c.key === 'notes' || has(p[c.key as 'top' | 'heart' | 'base'], c)) ||
        chips.some((c) => c.exclude && has(p.notes, c))
      ) {
        partial = true
        continue
      }
      rows.set(p.id, p)
    }
    next.push(data.next_cursor || null)
  }
  return { items: [...rows.values()], next, total: partial ? undefined : total, partial }
}

// Two confirmed duplicate source IDs. Retain the user's labels, memo and both ratings on conflicts.
export function reconcile(input: State, redirects: Record<string, string>): State {
  const shelf = { ...input.shelf }
  for (const [old, id] of Object.entries(redirects)) {
    const a = shelf[old],
      b = shelf[id]
    if (!a) continue
    shelf[id] = !b
      ? a
      : {
          lists: [...new Set([...b.lists, ...a.lists])],
          rating: b.rating || a.rating,
          memo: [
            ...new Set(
              [
                b.memo,
                a.memo,
                a.rating && b.rating && b.rating !== a.rating
                  ? 'Earlier rating · ' + a.rating + ' / 5'
                  : '',
              ].filter(Boolean),
            ),
          ].join('\n\n'),
        }
    delete shelf[old]
  }
  const ids = (xs: string[]) => [...new Set(xs.map((x) => redirects[x] || x))]
  return { ...input, shelf, recent: ids(input.recent), compare: ids(input.compare) }
}
