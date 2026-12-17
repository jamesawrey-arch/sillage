import { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Compass,
  Search,
  Flower2,
  Columns2,
  LibraryBig,
  ChevronLeft,
  ChevronRight,
  Settings2,
  Download,
  Upload,
} from 'lucide-react'
import {
  type Perfume,
  type Catalog,
  type Entry,
  type Chip,
  type Match,
  type Filters,
  blank,
  statuses,
  empty,
  norm,
} from './engine.ts'
import { type State, type Online, openLibrary, initial, persist, backup, restore } from './data.ts'
import { type Actions, WindowList, Sheet, Link, Credit } from './ui'
import { type PageProps, Discover, Detail, Comparison, EntryEditor } from './pages'
import { SearchPage, Notes } from './Search'
import './style.css'

const tabs = ['Discover', 'Search', 'Notes', 'Compare', 'Collection'],
  icons = [Compass, Search, Flower2, Columns2, LibraryBig]
const route = () => decodeURI(location.hash.slice(1)) || 'Discover'
const scroller = new Map<string, number>()
function go(to: string) {
  if (route() === to) {
    window.scrollTo(0, 0)
    return
  }
  scroller.set(route(), scrollY)
  history.pushState({ from: route() }, '', '#' + encodeURI(to))
  window.dispatchEvent(new Event('route'))
}
function back() {
  if (history.state?.from) history.back()
  else go('Discover')
}
function useSearch(catalog: Catalog, f: Filters) {
  const [matches, update] = useState<Match>({
    ids: [],
    parsed: [],
    suggestions: [],
    corrections: [],
  })
  const [pending, busy] = useState(true)
  const worker = useRef<Worker | null>(null),
    req = useRef(0)
  useEffect(() => {
    const w = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e) => {
      if (e.data.id === req.current) {
        update(e.data)
        busy(false)
      }
    }
    w.postMessage({ catalog })
    worker.current = w
    return () => w.terminate()
  }, [catalog])
  useLayoutEffect(() => {
    busy(true)
  }, [catalog, f])
  useEffect(() => {
    worker.current?.postMessage({ id: ++req.current, filters: f })
  }, [catalog, f])
  return { match: matches, pending }
}

function PhoneGuide() {
  const [image, setImage] = useState('')
  const onNetwork =
    location.protocol === 'http:' &&
    location.hostname !== 'localhost' &&
    location.hostname !== '127.0.0.1'
  const url = location.origin + location.pathname
  useEffect(() => {
    if (onNetwork)
      import('qrcode')
        .then((m) => m.default.toDataURL(url, { width: 360, margin: 4 }))
        .then(setImage)
        .catch(() => {})
  }, [])
  if (onNetwork)
    return (
      <>
        <h3>Connect an iPhone</h3>
        <p>
          On the same home network, scan this code or open <a href={url}>{url}</a> in Safari. Keep
          the computer and Wi-Fi launcher running. This address uses HTTP and needs a live
          connection. Use only on a trusted network.
        </p>
        {image && (
          <img
            src={image}
            alt="Scan in Camera to open Sillage on the home network"
            width={190}
            height={190}
          />
        )}
      </>
    )
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost')
    return (
      <>
        <h3>Use on iPhone</h3>
        <p>
          Open the iPhone launcher on this PC for a separate home network address. Your saved items
          stay in the browser where you add them.
        </p>
      </>
    )
  return (
    <>
      <h3>Install on iPhone</h3>
      <p>
        In Safari, open Share, select Add to Home Screen, enable Open as Web App if shown and tap
        Add. Open once with a connection to finish caching.
      </p>
    </>
  )
}
function App({ catalog, seed, storage }: { catalog: Catalog; seed: State; storage: boolean }) {
  const [state, change] = useState(seed),
    [path, navigate] = useState(route),
    [modal, show] = useState(''),
    [toast, notify] = useState('')
  const [err, setError] = useState(
    storage ? '' : 'Storage unavailable. Export your collection before closing this tab.',
  )
  const [f, set] = useState<Filters>(blank),
    [exclude, setExclude] = useState(false),
    [focus, focusNext] = useState(false)
  const [remote, setRemote] = useState<{ query: string; result: Online } | null>(null)
  const [group, select] = useState('All'),
    [query, filter] = useState('')
  const [update, install] = useState<ServiceWorker | null>(null)
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const had = !!navigator.serviceWorker.controller
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had) location.reload()
    })
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((r) => {
        if (r.waiting && had) install(r.waiting)
        r.onupdatefound = () => {
          const w = r.installing
          if (w)
            w.onstatechange = () => {
              if (w.state === 'installed' && had) install(w)
            }
        }
      })
      .catch(() => setError('Offline installation failed. Reopen on a stable connection.'))
  }, [])
  const prev = useRef(seed)
  useLayoutEffect(() => {
    if (state === prev.current) return
    prev.current = state
    if (storage)
      persist(state).catch(() =>
        setError('Could not save locally. Export a backup before leaving.'),
      )
  }, [state, storage])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => notify(''), 3000)
    return () => clearTimeout(timer)
  }, [toast])
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual'
    const move = (e: Event) => {
      const dest = route()
      show('')
      filter('')
      navigate(dest)
      requestAnimationFrame(() =>
        window.scrollTo(0, e.type === 'popstate' ? scroller.get(dest) || 0 : 0),
      )
    }
    window.addEventListener('route', move)
    window.addEventListener('popstate', move)
    return () => {
      window.removeEventListener('route', move)
      window.removeEventListener('popstate', move)
    }
  }, [])
  const all = useMemo(() => [...catalog.items, ...state.saved], [catalog, state.saved])
  const indexed = useMemo(() => ({ ...catalog, items: all }), [all, catalog])
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all])
  const facets = useMemo(() => {
    const unique = (a: string[]) =>
      [...new Set(a.filter(Boolean))].sort((a, b) => a.localeCompare(b))
    return {
      brand: unique(all.map((p) => p.brand)),
      family: unique(all.flatMap((p) => [p.family, p.secondary || ''])),
      accord: unique(all.flatMap((p) => [...p.traits, ...(p.accords || [])])),
    }
  }, [all])
  const { match, pending } = useSearch(indexed, f)
  const items = useMemo(
    () => match.ids.map((id) => byId.get(id)).filter((v): v is Perfume => !!v),
    [byId, match.ids],
  )
  const cached = (p: Perfume, s: State) =>
    p.provider === '10ML' && !s.saved.includes(p)
      ? [p, ...s.saved.filter((i) => i.id !== p.id)]
      : s.saved
  function open(p: Perfume) {
    change((s) => ({
      ...s,
      recent: [p.id, ...s.recent.filter((id) => id !== p.id)].slice(0, 50),
      saved: cached(p, s),
    }))
    go('fragrance/' + p.id)
  }
  function save(p: Perfume, entry: Entry) {
    change((s) => {
      const shelf = { ...s.shelf }
      if (entry.lists.length || entry.rating || entry.memo.trim()) shelf[p.id] = entry
      else delete shelf[p.id]
      return { ...s, shelf, saved: cached(p, s) }
    })
  }
  function toggle(p: Perfume) {
    const entry = state.shelf[p.id] || empty
    const on = entry.lists.includes('Favorite')
    save(p, {
      ...entry,
      lists: on ? entry.lists.filter((v) => v !== 'Favorite') : [...entry.lists, 'Favorite'],
    })
    notify(on ? 'Removed from favorites' : 'Added to favorites')
  }
  function find(...chips: Chip[]) {
    set({ ...blank, chips })
    setRemote(null)
    focusNext(false)
    setExclude(false)
    go('Search')
  }
  const actions: Actions = { shelf: state.shelf, open, toggle }
  const props: PageProps = { actions, all, state, go, find, byId }
  const p = path.startsWith('fragrance/') ? byId.get(path.slice(10)) : undefined
  const settings = () => show('Settings & backups')
  function compare() {
    if (!p) return
    if (!state.compare.includes(p.id)) {
      if (state.compare.length >= 3) {
        notify('Remove a fragrance in Compare first')
        return
      }
      change({ ...state, compare: [...state.compare, p.id] })
    }
    go('Compare')
  }
  function exportJSON() {
    const u = URL.createObjectURL(new Blob([backup(state)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = u
    a.download = 'sillage-collection-' + new Date().toISOString().slice(0, 10) + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(u), 60000)
  }
  async function importJSON(file?: File) {
    if (!file) return
    try {
      if (file.size > 16 * 1024 * 1024) throw Error()
      const next = restore(await file.text(), state)
      if (
        !confirm(
          'Merge this backup? Matching entries will use the backup’s ratings, lists and notes.',
        )
      )
        return
      change(next)
      notify('Collection imported')
      show('')
      select('All')
      go('Collection')
    } catch {
      show('')
      notify('Invalid backup. No changes made.')
    }
  }
  const recent = path === 'Recent'
  const collection = (recent ? state.recent : Object.keys(state.shelf).reverse())
    .map((id) => byId.get(id))
    .filter(
      (v): v is Perfume =>
        !!v &&
        (recent || group === 'All' || state.shelf[v.id]?.lists.includes(group)) &&
        norm(v.brand + ' ' + v.name).includes(norm(query)),
    )
  const missing = Object.keys(state.shelf).filter((id) => !byId.has(id))
  const active = p ? history.state?.from || 'Search' : path
  const directory = path === 'Brands' ? 'brand' : 'family'
  return (
    <div className="app">
      <main id="content" key={path}>
        {err && (
          <p role="alert" className="warn">
            {err}
          </p>
        )}
        {update && (
          <button className="primary w-full" onClick={() => update.postMessage('activate')}>
            Install available update
          </button>
        )}
        {path === 'Discover' ? (
          <Discover
            {...props}
            settings={settings}
            search={() => {
              find()
              focusNext(true)
            }}
          />
        ) : path === 'Search' ? (
          <SearchPage
            {...{ f, set, match, pending, go, items, actions, facets, focus, remote, setRemote }}
            advanced={(x) => {
              setExclude(x)
              setRemote(null)
              focusNext(false)
              go('Notes')
            }}
          />
        ) : path === 'Notes' ? (
          <Notes
            {...{ f, set, match, pending, go, exclude, setExclude }}
            tags={catalog.dictionary}
          />
        ) : path === 'Compare' ? (
          <Comparison
            {...props}
            add={() => find()}
            remove={(id) => change({ ...state, compare: state.compare.filter((x) => x !== id) })}
          />
        ) : path === 'Collection' || recent ? (
          <>
            <header className="topbar row">
              {recent && (
                <button className="circle" aria-label="Back" onClick={back}>
                  <ChevronLeft />
                </button>
              )}
              <h1>{recent ? 'Recently viewed' : 'Collection'}</h1>
              <button className="circle" aria-label="Settings and backups" onClick={settings}>
                <Settings2 />
              </button>
            </header>
            {!recent && (
              <div className="scroll">
                {['All', ...statuses].map((s) => (
                  <button
                    className="pill"
                    key={s}
                    aria-pressed={s === group}
                    onClick={() => select(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <div className="field">
              <Search />
              <input
                value={query}
                onChange={(e) => filter(e.target.value)}
                type="search"
                aria-label="Filter collection"
                placeholder="Filter by name or brand"
              />
            </div>
            <div className="row count">
              <h2>
                {collection.length} {collection.length === 1 ? 'fragrance' : 'fragrances'}
              </h2>
              {recent && (
                <button className="gold" onClick={() => change({ ...state, recent: [] })}>
                  Clear history
                </button>
              )}
            </div>
            {!!missing.length && (
              <p>
                {missing.length} entries are unavailable in this catalog. Your backup retains them.
              </p>
            )}
            {!collection.length ? (
              <div className="empty">
                <LibraryBig />
                <h2>{query ? 'No matches' : 'Nothing here yet'}</h2>
                <p>Tap the heart on a fragrance or add it to a list from its profile.</p>
                <button className="primary" onClick={() => find()}>
                  Find fragrances
                </button>
              </div>
            ) : (
              <>
                {collection.some((i) => i.provider === '10ML') && <Credit />}
                <WindowList
                  items={collection}
                  actions={actions}
                  extra={(p) => {
                    const e = state.shelf[p.id]
                    return e
                      ? [e.rating ? e.rating + ' / 5' : '', ...e.lists, e.memo]
                          .filter(Boolean)
                          .join(' · ')
                      : ''
                  }}
                />
              </>
            )}
          </>
        ) : path === 'Brands' || path === 'Families' ? (
          <>
            <header className="row topbar">
              <button aria-label="Back" onClick={back} className="circle">
                <ChevronLeft />
              </button>
              <h1>{path}</h1>
            </header>
            <div className="field">
              <Search />
              <input
                aria-label="Filter list"
                type="search"
                placeholder={'Search ' + path.toLowerCase()}
                value={query}
                onChange={(e) => filter(e.target.value)}
              />
            </div>
            {facets[directory]
              .filter((v) => norm(v).includes(norm(query)))
              .map((v) => (
                <button
                  className="choice"
                  key={v}
                  onClick={() => find({ key: directory, value: v })}
                >
                  {v}
                  <ChevronRight />
                </button>
              ))}
            {state.saved.length > 0 && <Credit />}
          </>
        ) : p ? (
          <Detail
            {...props}
            p={p}
            back={back}
            edit={() => show('My collection')}
            compare={compare}
          />
        ) : (
          <div className="empty">
            <h2>Unavailable here</h2>
            <p>This profile might only be saved on another device.</p>
            <button className="gold" onClick={() => go('Discover')}>
              Discover fragrances
            </button>
          </div>
        )}
      </main>
      <nav aria-label="Main">
        {tabs.map((t, i) => {
          const Icon = icons[i]
          return (
            <button
              key={t}
              aria-current={active === t ? 'page' : undefined}
              onClick={() => {
                setExclude(false)
                focusNext(false)
                go(t)
              }}
            >
              <Icon size={24} />
              {t}
              {t === 'Compare' && state.compare.length > 0 && <b>{state.compare.length}</b>}
            </button>
          )
        })}
      </nav>
      {toast && !modal && <aside role="status">{toast}</aside>}
      {modal && (
        <Sheet title={modal} close={() => show('')}>
          {modal === 'My collection' && p ? (
            <EntryEditor
              entry={state.shelf[p.id]}
              save={(v) => {
                save(p, v)
                show('')
                notify('Collection updated')
              }}
            />
          ) : (
            <>
              <p>
                Saved on this device only. Export before clearing Safari data, changing phones or
                removing Sillage.
              </p>
              <button className="choice" onClick={exportJSON}>
                Export collection JSON <Download size={18} />
              </button>
              <label className="choice upload">
                Import collection JSON <Upload size={18} />
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    importJSON(e.currentTarget.files?.[0])
                    e.currentTarget.value = ''
                  }}
                />
              </label>
              <PhoneGuide />
              <h3>Data &amp; privacy</h3>
              <p>
                {catalog.items.length.toLocaleString()} built-in records · {state.saved.length}{' '}
                online profiles saved. Personal lists and history remain in this browser. Online
                sends your search filters to 10ML. Each opened online profile is stored on this
                device as a separate source record.
              </p>
              <p>
                Adapted from <Link href="https://www.scento.com/perfume-database">Scento</Link> ·
                October 29, 2026 ·{' '}
                <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>.
                Categories and aliases normalized, with individual brand corrections. Descriptors
                differ from measured accords.
              </p>
              <Credit />
              <p>
                Concept images illustrate three bottles. Other records use note artwork. The
                catalogs overlap and may contain alternate editions. Missing information is never
                treated as a zero rating.
              </p>
              <button
                className="gold link"
                onClick={() => {
                  change({
                    ...state,
                    saved: state.saved.filter(
                      (x) => state.shelf[x.id] || state.compare.includes(x.id),
                    ),
                    recent: [],
                  })
                  notify('History cleared')
                  show('')
                }}
              >
                Clear history and unused online profiles
              </button>
              <div className="flow">
                <Link href="licenses.txt">Third-party licenses</Link>
                {location.protocol === 'https:' && (
                  <Link href="https://github.com/jamesawrey-arch/sillage">
                    Project and documentation
                  </Link>
                )}
              </div>
            </>
          )}
        </Sheet>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
Promise.all([
  fetch('catalog.json').then((r) => {
    if (!r.ok) throw Error()
    return r.json()
  }),
  openLibrary().catch(() => null),
])
  .then(([catalog, state]) => {
    root.render(<App catalog={catalog} seed={state || initial} storage={!!state} />)
  })
  .catch(() =>
    root.render(
      <div className="empty">
        <h1>Sillage</h1>
        <p>Couldn’t load the catalog. Connect to the internet and retry.</p>
        <button className="primary" onClick={() => location.reload()}>
          Retry
        </button>
      </div>,
    ),
  )
