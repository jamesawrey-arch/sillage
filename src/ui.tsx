import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronRight, Heart, Leaf, Star, X } from 'lucide-react'
import {
  type Catalog,
  type Chip,
  type Perfume,
  type Entry,
  type Shelf,
  isNote,
  label,
  norm,
  layerNames,
  values,
  type Layer,
} from './engine.ts'
import { tenURL } from './data.ts'
export function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={15} />
    </a>
  )
}
export function Credit() {
  return (
    <div className="credit">
      <Link href={tenURL}>Data: 10ML Fragrance Index</Link>
    </div>
  )
}
export function Head({
  children,
  action,
  go,
}: {
  children: ReactNode
  action?: string
  go?: () => void
}) {
  return (
    <div className="row headline">
      <h2>{children}</h2>
      {action && (
        <button className="gold link" onClick={go}>
          {action}
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  )
}
const art = [
  'vanilla',
  'tobacco',
  'bergamot',
  'oud',
  'cinnamon',
  'pepper',
  'incense',
  'cistus',
  'osmanthus',
  'musk',
  'cedarwood',
  'lavender',
]
let images: Record<string, string> = {}
const editions = new Map<string, Perfume>()
export function configureMedia(catalog: Catalog) {
  images = catalog.noteImages || {}
  for (const p of catalog.items) if (p.editorial) editions.set('10ml:' + p.editorial, p)
}
export function NoteArt({ n }: { n: string }) {
  const url = images[n.toLowerCase()]
  const [broken, set] = useState('')
  if (url && broken !== url)
    return (
      <img
        decoding="async"
        loading="lazy"
        onError={() => set(url)}
        className="botanical photo"
        alt=""
        src={url}
      />
    )
  const i = art.indexOf(norm(n))
  if (i < 0 || url)
    return (
      <span aria-hidden="true" className="symbol">
        <Leaf size={19} />
      </span>
    )
  return (
    <span
      className="botanical"
      style={{
        backgroundPosition: (i % 4) * 32.95 + 0.6 + '% ' + (Math.floor(i / 4) * 49.2 + 0.8) + '%',
      }}
    />
  )
}
export function Bottle({ p }: { p: Perfume }) {
  const [failed, set] = useState('')
  const match = editions.get(p.id)
  const url =
    p.provider === '10ML'
      ? match?.concentration === p.concentration && match?.brand === p.brand
        ? match?.image
        : undefined
      : p.image
  if (url && url !== failed)
    return (
      <img
        className="bottle"
        loading="lazy"
        decoding="async"
        alt={[p.brand, p.name, p.concentration, 'bottle'].filter(Boolean).join(' ')}
        src={url}
        onError={() => set(url)}
      />
    )
  return (
    <div className="fallback" role="img" aria-label="Sillage · bottle photo pending">
      <img src="mark.svg" width="32" height="39" alt="" />
      <span>Sillage</span>
    </div>
  )
}
export function Favorite({
  p,
  on,
  toggle,
}: {
  p: Perfume
  on: boolean
  toggle: (p: Perfume) => void
}) {
  return (
    <button
      className={'heart ' + (on ? 'gold' : '')}
      aria-label={'Favorite ' + p.name}
      aria-pressed={on}
      onClick={() => toggle(p)}
    >
      <Heart size={22} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Tile({ p, open, info }: { p: Perfume; open: (p: Perfume) => void; info?: string }) {
  return (
    <button className="tile" onClick={() => open(p)}>
      <div className="art">
        <Bottle p={p} />
      </div>
      <div className="caption">
        <div className="eyebrow">{p.brand}</div>
        <h3>{p.name}</h3>
        {p.concentration && !norm(p.name).includes(norm(p.concentration)) && (
          <small>{p.concentration}</small>
        )}
        {info && <small>{info}</small>}
        {p.provider === '10ML' && <small>10ML</small>}
      </div>
    </button>
  )
}
export function Rail({
  items,
  open,
  info,
}: {
  items: Perfume[]
  open: (p: Perfume) => void
  info?: (p: Perfume) => string
}) {
  return (
    <>
      <div className="rail">
        {items.map((p) => (
          <Tile key={p.id} p={p} open={open} info={info?.(p)} />
        ))}
      </div>
      {items.some((p) => p.editorial || p.provider === '10ML') && <Credit />}
    </>
  )
}
export type Actions = { shelf: Shelf; open: (p: Perfume) => void; toggle: (p: Perfume) => void }
export function Result({
  p,
  actions,
  chips = [],
  extra,
}: {
  p: Perfume
  actions: Actions
  chips?: Chip[]
  extra?: string
}) {
  const notes = values(p),
    selected = chips.filter((c) => isNote(c) && !c.exclude).map((c) => norm(c.value))
  const matches = notes.filter((v) => selected.includes(norm(v)))
  const hints = (matches.length ? matches : notes).slice(0, 3)
  const entry = actions.shelf[p.id]
  return (
    <article className="card">
      <button
        className="hit"
        onClick={() => actions.open(p)}
        aria-label={'Open ' + p.brand + ' ' + p.name}
      >
        <div className="mini">
          <Bottle p={p} />
        </div>
        <div className="data">
          <div className="eyebrow">
            {p.provider === '10ML' ? '10ML · ' : ''}
            {p.brand}
          </div>
          <h3>{p.name}</h3>
          <div className="sub">{[p.concentration, p.family].filter(Boolean).join('  ·  ')}</div>
          {extra ? (
            <div className="short">{extra}</div>
          ) : (
            <div className="highlights">
              {hints.slice(0, 2).map((v) => (
                <span key={v} className={matches.length ? 'checked' : ''}>
                  {matches.length > 0 && <Check size={13} />}
                  {v}
                </span>
              ))}
            </div>
          )}
        </div>
      </button>
      <Favorite p={p} on={!!entry?.lists.includes('Favorite')} toggle={actions.toggle} />
      {p.rating && (
        <span className="rating" aria-label={'Community rating ' + p.rating}>
          <Star size={15} />
          {p.rating}
        </span>
      )}
    </article>
  )
}
export function WindowList({
  items,
  actions,
  chips,
  extra,
}: {
  items: Perfume[]
  actions: Actions
  chips?: Chip[]
  extra?: (p: Perfume) => string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [range, set] = useState([0, 12])
  useLayoutEffect(() => {
    let frame = 0
    const el = box.current!
    const measure = () => {
      const top = -el.getBoundingClientRect().top,
        h = parseFloat(getComputedStyle(el).getPropertyValue('--row'))
      const a = Math.min(items.length, Math.max(0, Math.floor(top / h) - 5)),
        b = Math.max(10, Math.ceil((top + innerHeight) / h) + 6)
      set((old) => (a === old[0] && b === old[1] ? old : [a, b]))
    }
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    const ob = new ResizeObserver(update)
    ob.observe(document.body)
    window.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      ob.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [items])
  return (
    <div
      className="window"
      ref={box}
      style={{
        height: 'calc(var(--row) * ' + items.length + ')',
        paddingTop: 'calc(var(--row) * ' + range[0] + ')',
      }}
    >
      {items.slice(range[0], range[1]).map((p) => (
        <Result key={p.id} p={p} actions={actions} chips={chips} extra={extra?.(p)} />
      ))}
    </div>
  )
}
export function ChipButton({ c, remove }: { c: Chip; remove: () => void }) {
  return (
    <button
      type="button"
      className={'chip ' + (c.exclude ? 'negative' : '')}
      onClick={remove}
      aria-label={'Remove ' + c.value}
    >
      {isNote(c) && <NoteArt n={c.value} />}
      <span>
        {c.exclude
          ? 'No '
          : c.key !== 'notes' && isNote(c)
            ? layerNames[c.key as Layer] + ' · '
            : ''}
        {c.value}
      </span>
      <X size={15} />
    </button>
  )
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const dlg = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dlg.current!
    d.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      ref={dlg}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="sheet">
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Close" className="circle" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Metrics({ p }: { p: Perfume }) {
  const fields = [
    ['Family', p.family],
    ['Secondary family', p.secondary],
    ['Classification', p.gender && label(p.gender)],
    ['Season', p.seasons.map(label).join(', ')],
    ['Time & occasion', p.times.map(label).join(', ')],
    ['Community score', p.rating && p.rating + ' / 5'],
    ['Ratings', p.ratings],
    ['Written reviews', p.reviews],
  ].filter(([, v]) => v !== undefined && v !== null && v !== '')
  const descriptors = p.accords?.length ? p.accords : p.traits
  const levels = (['longevity', 'projection', 'sillage'] as const).filter((k) => p[k] != null)
  const bars =
    p.accords?.length &&
    descriptors.every((x) => {
      const n = p.accordStrengths?.[x]
      return n != null && n >= 0 && n <= 100
    })
  return (
    <>
      {!!fields.length && (
        <>
          <h2>Profile</h2>
          <dl>
            {fields.map(([a, b]) => (
              <div key={a}>
                <dt>{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {!!descriptors.length && (
        <>
          <h3>{p.accords?.length ? 'Main accords' : 'Scent character'}</h3>
          <div className={bars ? 'bars' : 'flow'}>
            {descriptors.map((x, i) =>
              bars ? (
                <div key={x}>
                  <span>{label(x)}</span>
                  <meter
                    min={0}
                    max={100}
                    value={p.accordStrengths![x]}
                    aria-label={x}
                    style={{ color: ['#cfa570', '#b58978', '#91af9b', '#a297be'][i % 4] }}
                  />
                </div>
              ) : (
                <span key={x} className="tag">
                  {label(x)}
                </span>
              ),
            )}
          </div>
        </>
      )}
      {!!levels.length && (
        <>
          <h3>
            Performance <small>· Editorial estimates</small>
          </h3>
          {levels.map((k) => (
            <div className="level" key={k}>
              <span>{label(k)}</span>
              <meter min="0" max="5" value={p[k]} aria-label={k} />
              {p[k]} / 5
            </div>
          ))}
        </>
      )}
      {(p.editorial || p.provider === '10ML') && <Credit />}
    </>
  )
}
