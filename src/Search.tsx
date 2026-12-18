import { useState, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react'
import {
  ArrowDownUp,
  ChevronLeft,
  CircleMinus,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  Check,
} from 'lucide-react'
import {
  type Chip,
  type Tag,
  type Layer,
  type Match,
  type Filters,
  type Perfume,
  layerNames,
  layers,
  blank,
  isNote,
  same,
  norm,
  sortList,
  sorts,
} from './engine.ts'
import { online, type Online } from './data.ts'
import { Head, WindowList, ChipButton, NoteArt, Credit, Sheet, type Actions } from './ui'
type Props = {
  f: Filters
  set: Dispatch<SetStateAction<Filters>>
  go: (s: string) => void
  match: Match
  pending: boolean
}
export function Active({ f, set }: Pick<Props, 'f' | 'set'>) {
  return (
    <>
      {f.chips.map((c, i) => (
        <ChipButton
          key={i}
          c={c}
          remove={() => set({ ...f, chips: f.chips.filter((_, j) => j !== i) })}
        />
      ))}
    </>
  )
}
export function Notes({
  tags,
  f,
  set,
  go,
  match,
  pending,
  exclude,
  setExclude,
}: Props & { tags: Tag[]; exclude: boolean; setExclude: (x: boolean) => void }) {
  const [q, query] = useState(''),
    [group, pick] = useState('All categories'),
    [layer, position] = useState<Layer>('notes')
  const groups = useMemo(() => [...new Set(tags.flatMap((t) => t.tags))].sort(), [tags])
  const show = tags
    .filter(
      (t) =>
        (group === 'All categories' || t.tags.includes(group)) &&
        [t.name, ...t.aliases].some((n) => norm(n).includes(norm(q))),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <>
      <header className="topbar row">
        <h1>Notes</h1>
        <button
          className="gold"
          onClick={() => {
            set(blank)
            setExclude(false)
            position('notes')
            query('')
            pick('All categories')
          }}
        >
          Reset
        </button>
      </header>
      <div className="field">
        <Search size={21} />
        <input
          aria-label="Search notes"
          type="search"
          value={q}
          placeholder="Find a fragrance note"
          onChange={(e) => query(e.target.value)}
        />
      </div>
      <div className="switch layers">
        {layers.map((k) => (
          <button
            key={k}
            disabled={exclude && k !== 'notes'}
            aria-pressed={!exclude ? layer === k : k === 'notes'}
            onClick={() => position(k)}
          >
            {layerNames[k]}
          </button>
        ))}
      </div>
      <div className="row gap-2">
        <select aria-label="Note category" value={group} onChange={(e) => pick(e.target.value)}>
          {['All categories', ...groups].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <button
          className={'link ' + (exclude ? 'negative' : '')}
          aria-pressed={exclude}
          onClick={() => setExclude(!exclude)}
        >
          <CircleMinus size={18} /> {exclude ? 'Excluding' : 'Exclude'}
        </button>
      </div>
      {!!f.chips.length && (
        <div className="flow my-3">
          <Active f={f} set={set} />
        </div>
      )}
      <div className="chipsGrid">
        {show.map((t, i) => {
          const chip: Chip = { key: exclude ? 'notes' : layer, value: t.name, exclude }
          const selected = f.chips.some((c) => same(c, chip) && !!c.exclude === exclude)
          return (
            <button
              className={'notePick ' + (selected ? (exclude ? 'negative' : 'picked') : '')}
              key={t.name}
              aria-pressed={selected}
              onClick={() => {
                const keep = f.chips.filter(
                  (c) => !same(c, chip) && !(c.value === chip.value && (exclude || c.exclude)),
                )
                set({ ...f, chips: selected ? keep : [...keep, chip] })
              }}
            >
              <NoteArt n={t.name} />
              <span>{t.name}</span>
              {selected && <Check size={16} />}
            </button>
          )
        })}
      </div>
      {!show.length && <p>No notes in this category match.</p>}
      <div className="float">
        <button
          className="primary w-full"
          onClick={() => {
            setExclude(false)
            go('Search')
          }}
        >
          Show {pending ? '…' : match.ids.length.toLocaleString()} on-device matches
        </button>
      </div>
      <div style={{ height: 72 }} />
    </>
  )
}
const chipLabel = {
  ...layerNames,
  notes: 'Note',
  family: 'Family',
  brand: 'Brand',
  text: 'Fragrance',
  accord: 'Accord or trait',
}
export function SearchPage({
  f,
  set,
  go,
  match,
  pending,
  actions,
  items,
  facets,
  focus,
  advanced,
  remote,
  setRemote,
}: {
  actions: Actions
  items: Perfume[]
  facets: Record<string, string[]>
  focus: boolean
  advanced: (exclude: boolean) => void
  remote: { query: string; result: Online } | null
  setRemote: (v: { query: string; result: Online } | null) => void
} & Props) {
  const [modal, show] = useState(''),
    [hasFocus, focused] = useState(false)
  const [web, useWeb] = useState(!!remote),
    [loading, busy] = useState(false),
    [error, warn] = useState('')
  const input = useRef<HTMLInputElement>(null),
    ctl = useRef<AbortController | null>(null)
  const key = JSON.stringify([f.chips, f.q, f.any])
  const live = remote?.query === key ? remote.result : null
  useEffect(() => {
    return () => ctl.current?.abort()
  }, [key])
  const run = async (more = false) => {
    useWeb(true)
    busy(true)
    warn('')
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    const timer = setTimeout(() => c.abort('timeout'), 18000)
    try {
      const result = await online(match.parsed, f.any, c.signal, more && live ? live : undefined)
      if (!c.signal.aborted) setRemote({ query: key, result })
    } catch (e) {
      if (!c.signal.aborted) warn((e as Error).message)
      else if (c.signal.reason === 'timeout')
        warn('The request timed out. Retry or use on-device search.')
    } finally {
      clearTimeout(timer)
      if (ctl.current === c) busy(false)
    }
  }
  const patch = (v: Partial<Filters>) => {
    set({ ...f, ...v })
    warn('')
  }
  const commit = (chosen?: Chip) => {
    const terms = match.parsed.slice(f.chips.length)
    if (chosen) terms.splice(-1, 1, chosen)
    let chips = [...f.chips]
    for (const c of terms) {
      chips = chips.filter(
        (x) =>
          !same(c, x) &&
          !(c.value === x.value && x.exclude) &&
          !(c.key === x.key && ['brand', 'family'].includes(x.key)),
      )
      chips.push(c)
    }
    patch({ chips, q: '' })
    input.current?.blur()
    focused(false)
  }
  const visible = web ? sortList([...(live?.items || [])], f.sort) : items
  const choices = [
    'Best match',
    ...Object.entries(sorts)
      .filter(([, k]) => visible.some((p) => p[k] != null))
      .map(([s]) => s),
    'Alphabetical',
  ]
  const activeSort = choices.includes(f.sort) ? f.sort : 'Best match'
  const ready = !pending && !loading
  return (
    <>
      <header className="topbar row">
        <h1>Search</h1>
        <button className="gold link" onClick={() => show('Filters')}>
          <SlidersHorizontal size={19} />
          Filters
        </button>
      </header>
      <form
        className="field searchfield"
        onClick={(e) => {
          if (e.target === e.currentTarget) input.current?.focus()
        }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!pending) commit()
        }}
      >
        <Search size={21} />
        <Active
          f={f}
          set={(fn) => {
            if (typeof fn === 'function') set(fn)
            else patch(fn)
          }}
        />
        <input
          ref={input}
          type="text"
          autoCorrect="off"
          enterKeyHint="search"
          autoFocus={focus}
          value={f.q}
          onFocus={() => focused(true)}
          onBlur={() => setTimeout(() => focused(false), 180)}
          placeholder={f.chips.length ? '' : 'Fragrance, brand or notes'}
          aria-label="Search fragrances"
          onChange={(e) => patch({ q: e.target.value })}
        />
        {f.q ? (
          <button type="button" aria-label="Clear text" onClick={() => patch({ q: '' })}>
            <X size={21} />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Add notes"
            className="gold"
            onClick={() => advanced(false)}
          >
            <Plus />
          </button>
        )}
      </form>
      {hasFocus && !!f.q && !pending && (
        <div className="suggest">
          {match.suggestions.map((c, i) => (
            <button
              key={i}
              onMouseDown={(e) => e.preventDefault()}
              className="choice"
              onClick={() => commit(c)}
            >
              {c.value}
              <small>{chipLabel[c.key]}</small>
            </button>
          ))}
        </div>
      )}
      {!!match.corrections.length && !pending && <p>Matched as {match.corrections.join(', ')}</p>}
      <div className="row modes">
        <div className="switch">
          {['Match all', 'Any'].map((s, i) => (
            <button key={s} aria-pressed={f.any === !!i} onClick={() => patch({ any: !!i })}>
              {s}
            </button>
          ))}
        </div>
        <button className="link gold" onClick={() => advanced(true)}>
          <CircleMinus size={18} />
          Exclude note
        </button>
      </div>
      <div className="tabs">
        <button
          aria-pressed={!web}
          onClick={() => {
            ctl.current?.abort()
            useWeb(false)
            setRemote(null)
            warn('')
          }}
        >
          On device
        </button>
        <button aria-pressed={web} disabled={!ready} onClick={() => run()}>
          Online
        </button>
        {(f.chips.length > 0 || f.q) && (
          <button
            className="gold clear"
            onClick={() => {
              set(blank)
              setRemote(null)
              useWeb(false)
              warn('')
            }}
          >
            Clear all
          </button>
        )}
      </div>
      {web && (
        <>
          <Credit />
          <p>
            Online search sends these filters to 10ML. Open a result to cache its details. Sorting
            applies to loaded results.
          </p>
          {(!live || error) && !loading && (
            <button className="primary w-full" disabled={pending} onClick={() => run()}>
              Search 10ML
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          {loading && <p role="status">Searching 10ML…</p>}
        </>
      )}
      {(!web || live) && (
        <>
          <div className="row count">
            <h2 aria-live="polite">
              {(live && web ? (live.total ?? visible.length) : visible.length).toLocaleString()}{' '}
              {web && live?.partial
                ? 'loaded'
                : visible.length === 1 && (!web || live?.total === 1)
                  ? 'match'
                  : 'matches'}
            </h2>
            <button className="link" onClick={() => show('Sort results')}>
              {activeSort}
              <ArrowDownUp size={16} />
            </button>
          </div>
          {!ready && !web && <small>Updating…</small>}
          {web && live?.partial && (
            <p>Filtered from fetched pages. Broadened suggestions are omitted.</p>
          )}
          {!visible.length && ready && (
            <div className="empty">
              <Search />
              <h2>No matching scents</h2>
              <p>Remove a filter or try matching any note.</p>
              <button
                className="gold"
                onClick={() => {
                  set(blank)
                  useWeb(false)
                  setRemote(null)
                }}
              >
                Reset search
              </button>
            </div>
          )}
          {!web && visible.some((p) => p.editorial || p.provider === '10ML') && <Credit />}
          <WindowList items={visible} actions={actions} chips={match.parsed} />
          {web && live?.next.some(Boolean) && (
            <button className="secondary w-full" disabled={!ready} onClick={() => run(true)}>
              Load more results
            </button>
          )}
        </>
      )}
      {modal && (
        <Sheet title={modal} close={() => show('')}>
          {modal === 'Filters' ? (
            <>
              {(['brand', 'family', 'accord'] as const).map((k) => (
                <label key={k}>
                  {chipLabel[k]}
                  <select
                    value={f.chips.find((c) => c.key === k)?.value || ''}
                    onChange={(e) => {
                      const others = f.chips.filter((c) => c.key !== k)
                      patch({
                        chips: e.target.value
                          ? [...others, { key: k, value: e.target.value }]
                          : others,
                      })
                    }}
                  >
                    <option value="">Any</option>
                    {facets[k].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
              <button className="choice gold" onClick={() => advanced(false)}>
                Choose notes by layer <Plus />
              </button>
              <button className="choice" onClick={() => advanced(true)}>
                Exclude notes <CircleMinus />
              </button>
              <p>Exclusions only check listed notes. Unlisted materials may still be present.</p>
              <button className="primary w-full" onClick={() => show('')}>
                {web ? 'Done' : 'Show ' + match.ids.length + ' matches'}
              </button>
            </>
          ) : (
            choices.map((s) => (
              <button
                key={s}
                className="choice"
                onClick={() => {
                  patch({ sort: s })
                  show('')
                }}
              >
                {s}
                {s === activeSort && <Check />}
              </button>
            ))
          )}
        </Sheet>
      )}
    </>
  )
}
