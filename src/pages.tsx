import { useMemo, useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  Columns2,
  Plus,
  Settings2,
  Search,
  Check,
  X,
  Star,
} from 'lucide-react'
import {
  type Chip,
  type Perfume,
  type Entry,
  type Shelf,
  label,
  norm,
  layerNames,
  values,
  similar,
  profile,
  empty,
  statuses,
} from './engine.ts'
import {
  type Actions,
  Bottle,
  Favorite,
  Rail,
  Head,
  NoteArt,
  Link,
  Credit,
  Metrics,
  Result,
} from './ui'
import { type State } from './data'
export type PageProps = {
  all: Perfume[]
  state: State
  actions: Actions
  go: (path: string) => void
  find: (...chips: Chip[]) => void
  byId: Map<string, Perfume>
}
export const noteChip = (value: string): Chip => ({ key: 'notes', value })
function list(ids: string[], map: Map<string, Perfume>) {
  return ids.map((id) => map.get(id)).filter((p): p is Perfume => !!p)
}
export function Discover({
  state,
  actions,
  go,
  find,
  all,
  byId,
  settings,
  search,
}: { settings: () => void; search: () => void } & PageProps) {
  const hero = byId.get('parfums-de-marly-herod') || all[0]
  const recent = list(state.recent, byId),
    user = useMemo(() => profile(all, state.shelf), [all, state.shelf])
  const picks = useMemo(() => {
    const score = (p: Perfume) =>
      values(p).reduce((s, n) => s + (user.get(n) || 0), 0) / Math.sqrt(values(p).length || 1)
    return !user.size
      ? []
      : all
          .filter((p) => !state.shelf[p.id] && score(p) > 0)
          .sort((a, b) => score(b) - score(a))
          .slice(0, 8)
  }, [user, all, state.shelf])
  const upcoming = all
    .filter((p) => p.year)
    .sort((a, b) => b.year! - a.year!)
    .slice(0, 8)
  const mine = all
    .filter((p) => state.shelf[p.id]?.rating)
    .sort((a, b) => state.shelf[b.id].rating - state.shelf[a.id].rating)
    .slice(0, 8)
  const rated = all.filter((p) => p.rating).sort((a, b) => b.rating! - a.rating!)
  return (
    <>
      <header className="row topbar">
        <h1 className="wordmark">
          <img src="mark.svg" width="34" height="41" alt="" />
          Sillage
        </h1>
        <button className="circle" aria-label="Settings and backups" onClick={settings}>
          <Settings2 size={22} />
        </button>
      </header>
      <button className="field w-full" onClick={search}>
        <Search size={22} />
        Search fragrances, brands or notes
      </button>
      <button className="feature" onClick={() => actions.open(hero)}>
        <Bottle p={hero} />
        <div className="eyebrow">In focus</div>
        <div className="featureName">{hero.name}</div>
        <div>{hero.brand}</div>
        <span>
          View fragrance <ArrowRight size={17} />
        </span>
      </button>
      <Head action="All notes" go={() => go('Notes')}>
        Explore by note
      </Head>
      <div className="shelf">
        {['Vanilla', 'Tobacco', 'Bergamot', 'Oud', 'Lavender'].map((n) => (
          <button className="ingredient" key={n} onClick={() => find(noteChip(n))}>
            <NoteArt n={n} />
            {n}
          </button>
        ))}
      </div>
      <Head action={recent.length ? 'View all' : undefined} go={() => go('Recent')}>
        {recent.length ? 'Recently viewed' : 'Featured fragrances'}
      </Head>
      <Rail
        items={
          recent.length
            ? recent.slice(0, 8)
            : list(['tom-ford-tobacco-vanille', 'xerjoff-naxos'], byId)
        }
        open={actions.open}
      />
      {!!picks.length && (
        <>
          <Head>For you</Head>
          <p>Shared notes from favorites and personal ratings.</p>
          <Rail items={picks} open={actions.open} />
        </>
      )}
      {(['brand', 'family'] as const).map((k) => (
        <div className="browse" key={k}>
          <Head action="View all" go={() => go(k === 'brand' ? 'Brands' : 'Families')}>
            Browse by {k}
          </Head>
          <div className="flow">
            {[
              ...new Set(
                all
                  .filter((p) => p.rank)
                  .sort((a, b) => a.rank! - b.rank!)
                  .map((p) => p[k]),
              ),
            ]
              .slice(0, 7)
              .map((name) => (
                <button className="pill" key={name} onClick={() => find({ key: k, value: name })}>
                  {name}
                </button>
              ))}
          </div>
        </div>
      ))}
      {!!mine.length && (
        <>
          <Head>My top ratings</Head>
          <Rail
            items={mine}
            open={actions.open}
            info={(p) => 'My rating · ' + state.shelf[p.id].rating + ' / 5'}
          />
        </>
      )}
      {!!rated.length && (
        <>
          <Head>Top rated</Head>
          <Rail items={rated.slice(0, 8)} open={actions.open} />
        </>
      )}
      <Head>Latest dated releases</Head>
      <Rail items={upcoming} open={actions.open} info={(p) => String(p.year)} />
      <p>
        Only fragrances with known years are shown here. Community rankings appear when supported by
        the source.
      </p>
      <button className="gold link" onClick={settings}>
        Catalog, sources &amp; backups <ArrowRight size={16} />
      </button>
    </>
  )
}
export function Detail({
  p,
  actions,
  state,
  all,
  find,
  back,
  edit,
  compare,
}: { p: Perfume; back: () => void; edit: () => void; compare: () => void } & PageProps) {
  const entry = state.shelf[p.id],
    checked = state.compare.includes(p.id)
  const matches = useMemo(() => similar(p, all, profile(all, state.shelf)), [p, all, state.shelf])
  const general = p.notes.filter((n) => ![...p.top, ...p.heart, ...p.base].includes(n))
  const source = p.brandUrl || p.url
  return (
    <div className="detail">
      <div className="hero">
        <Bottle p={p} />
        <div className="row tools">
          <button className="circle" aria-label="Back" onClick={back}>
            <ChevronLeft size={27} />
          </button>
          <Favorite p={p} on={!!entry?.lists.includes('Favorite')} toggle={actions.toggle} />
        </div>
      </div>
      <header className="identity">
        <button className="eyebrow" onClick={() => find({ key: 'brand', value: p.brand })}>
          {p.brand}
        </button>
        <h1>{p.name}</h1>
        <div>
          {[
            p.concentration || 'Concentration unavailable',
            p.year || 'Year unavailable',
            p.perfumers.join(', ') || 'Perfumer unavailable',
          ].join('  ·  ')}
        </div>
      </header>
      {p.provider === '10ML' && <Credit />}
      <div className="buttons">
        <button className="primary" onClick={edit}>
          <Plus size={20} />
          {entry ? 'Edit collection' : 'Add to collection'}
        </button>
        <button className="secondary" onClick={compare}>
          <Columns2 size={18} />
          {checked ? 'Comparing' : 'Compare'}
        </button>
      </div>
      <div className="row headline">
        <h2>Note pyramid</h2>
        <Link href={source}>{p.brandUrl ? 'From the brand' : p.provider}</Link>
      </div>
      <div className="pyramid">
        {(['top', 'heart', 'base', 'notes'] as const).map((k) => {
          const a = k === 'notes' ? general : p[k]
          if (k === 'notes' && !a.length) return null
          return (
            <div className="layer" key={k}>
              <div className="tier">{k === 'notes' ? 'Unplaced' : layerNames[k]}</div>
              <div className="levelnotes">
                {a.map((n) => (
                  <button className="ingredient" key={n} onClick={() => find(noteChip(n))}>
                    <NoteArt n={n} />
                    {n}
                  </button>
                ))}
                {!a.length && <p>Unavailable</p>}
              </div>
            </div>
          )
        })}
      </div>
      <p>
        {p.art
          ? 'Concept bottle illustration. '
          : !p.image
            ? 'Note artwork shown in place of a bottle photo. '
            : ''}
        Select a note to search across all layers.
      </p>
      <Metrics p={p} entry={entry} />
      {!!entry?.memo && (
        <>
          <h3>My notes</h3>
          <p className="whitespace-pre-wrap">{entry.memo}</p>
        </>
      )}
      <h2>Similar fragrances</h2>
      <p>
        Sillage estimates based on shared notes, layers, accords, family, concentration and your
        preferences. A high score doesn’t guarantee a similar smell.
      </p>
      {!matches.length && <p>No shared notes in the local catalog.</p>}
      {matches.some((m) => m.p.provider === '10ML') && <Credit />}
      {matches.map((m) => (
        <Result
          p={m.p}
          key={m.p.id}
          actions={actions}
          extra={
            m.score + '% · ' + m.shared.slice(0, 3).join(', ') + (m.family ? ' · Same family' : '')
          }
        />
      ))}
      <h2>Sources</h2>
      <div className="sources">
        <Link href={p.url}>{p.provider} record</Link>
        {p.brandUrl && p.brandUrl !== p.url && <Link href={p.brandUrl}>Brand notes</Link>}
        {p.credit && <Link href={p.credit}>Perfumer and year · Osmetheca</Link>}
      </div>
      {p.provider === 'Scento' && (
        <p>
          Adapted from <Link href="https://www.scento.com/perfume-database">Scento</Link> under{' '}
          <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>.{' '}
          {p.brandUrl
            ? 'Includes brand-verified note corrections.'
            : 'Labels normalized for search.'}
        </p>
      )}
    </div>
  )
}
export function EntryEditor({ entry = empty, save }: { entry?: Entry; save: (v: Entry) => void }) {
  const [draft, set] = useState(entry)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        save(draft)
      }}
    >
      {statuses.map((n) => {
        const checked = draft.lists.includes(n)
        return (
          <button
            type="button"
            key={n}
            aria-pressed={checked}
            className={'choice ' + (checked ? 'gold' : '')}
            onClick={() =>
              set({
                ...draft,
                lists: checked ? draft.lists.filter((s) => s !== n) : [...draft.lists, n],
              })
            }
          >
            {n}
            {checked ? <Check /> : <Plus />}
          </button>
        )
      })}
      <h3>My rating</h3>
      <div className="flow">
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            aria-label={i + ' stars'}
            type="button"
            aria-pressed={draft.rating === i}
            className="circle gold"
            onClick={() => set({ ...draft, rating: draft.rating === i ? 0 : i })}
          >
            <Star size={20} fill={draft.rating >= i ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      <label>
        Personal notes
        <textarea
          maxLength={12000}
          rows={3}
          value={draft.memo}
          onChange={(e) => set({ ...draft, memo: e.target.value })}
          placeholder="How does it wear on your skin?"
        />
      </label>
      <button className="primary w-full">Save changes</button>
      {entry !== empty && (
        <button
          className="danger w-full mt-2"
          type="button"
          onClick={() => {
            if (confirm('Remove this entry, including your rating and notes?')) save(empty)
          }}
        >
          Remove from collection
        </button>
      )}
    </form>
  )
}
export function Comparison({
  state,
  byId,
  actions,
  remove,
  add,
  find,
}: { remove: (id: string) => void; add: () => void } & PageProps) {
  const rows = list(state.compare, byId)
  const shared = (n: string) =>
    rows.filter((p) => values(p).some((v) => norm(v) === norm(n))).length
  return (
    <>
      <header className="topbar row">
        <h1>Compare</h1>
        {rows.length < 3 && (
          <button className="gold link" onClick={add}>
            <Plus size={18} /> Add scent
          </button>
        )}
      </header>
      {!rows.length ? (
        <div className="empty">
          <Columns2 />
          <h2>Side by side</h2>
          <p>Choose up to three fragrances to compare their notes and performance.</p>
          <button className="primary" onClick={add}>
            Choose a fragrance
          </button>
        </div>
      ) : (
        <>
          {rows.some((p) => p.provider === '10ML') && <Credit />}
          <div
            className="compareGrid"
            style={{ gridTemplateColumns: 'repeat(' + rows.length + ',minmax(0,1fr))' }}
          >
            {rows.map((p) => (
              <div className="compareItem" key={p.id}>
                <button
                  className="remove"
                  aria-label={'Remove ' + p.name}
                  onClick={() => remove(p.id)}
                >
                  <X size={18} />
                </button>
                <button onClick={() => actions.open(p)}>
                  <div className="art">
                    <Bottle p={p} />
                  </div>
                  <small>{p.brand}</small>
                  <h3>{p.name}</h3>
                </button>
              </div>
            ))}
          </div>
          {rows.length === 1 ? (
            <p>Add one or two more fragrances.</p>
          ) : (
            <>
              <h2>Shared notes</h2>
              <p>In at least two bottles. Counts show how many.</p>
              <div className="flow">
                {[...new Set(rows.flatMap(values))]
                  .filter((n) => shared(n) > 1)
                  .map((n) => (
                    <button key={n} className="pill gold" onClick={() => find(noteChip(n))}>
                      {n} · {shared(n)}
                    </button>
                  ))}
                {!rows.some((p) => values(p).some((n) => shared(n) > 1)) && 'None listed'}
              </div>
            </>
          )}
          {[
            'Unique notes',
            'Family',
            'Concentration',
            'Community rating',
            'My rating',
            'Longevity',
            'Projection',
            'Sillage',
            'Seasons',
            'Time of day',
            'Top',
            'Heart',
            'Base',
          ].map((k, i) => (
            <section className="measure" key={k}>
              <div className="eyebrow">{k}</div>
              <div
                className="compareGrid"
                style={{ gridTemplateColumns: 'repeat(' + rows.length + ',minmax(0,1fr))' }}
              >
                {rows.map((p) => {
                  const lvl = (v?: number) => (v ? v + ' / 5' : '—')
                  const cell = [
                    values(p).filter((n) => shared(n) === 1),
                    p.family,
                    p.concentration,
                    lvl(p.rating),
                    lvl(state.shelf[p.id]?.rating),
                    lvl(p.longevity),
                    lvl(p.projection),
                    lvl(p.sillage),
                    p.seasons.join(', '),
                    p.times.join(', '),
                    p.top,
                    p.heart,
                    p.base,
                  ][i]
                  return (
                    <div key={p.id}>
                      {Array.isArray(cell)
                        ? cell.length
                          ? cell.map((n) => (
                              <button
                                key={n}
                                className={shared(n) > 1 ? 'gold' : ''}
                                onClick={() => find(noteChip(n))}
                              >
                                {n}
                              </button>
                            ))
                          : i === 0
                            ? 'None'
                            : '—'
                        : cell || '—'}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
          <p>
            Gold notes appear in multiple bottles. A dash indicates missing data. Performance values
            are source estimates.
          </p>
        </>
      )}
    </>
  )
}
