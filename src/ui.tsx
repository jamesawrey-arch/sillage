import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Check, ChevronRight, Heart, Leaf, Star, X, Flower2 } from 'lucide-react'
import {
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
export function NoteArt({ n }: { n: string }) {
  const i = art.indexOf(norm(n))
  if (i < 0)
    return (
      <span aria-hidden="true" className="symbol">
        {label(n).slice(0, 2)}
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
  const [failed, set] = useState(false)
  if (p.art || (p.image && !failed))
    return (
      <img
        className={'bottle ' + (p.art || '')}
        loading="lazy"
        alt={p.art ? p.name + ' · concept illustration' : p.name}
        src={p.art ? p.art + '.webp' : p.image}
        onError={() => set(true)}
      />
    )
  const icon = values(p).find((v) => art.includes(norm(v)))
  return (
    <div
      className="fallback"
      role="img"
      aria-label={icon ? icon + ' note, bottle photo unavailable' : 'Bottle photo unavailable'}
    >
      {icon ? <NoteArt n={icon} /> : <Flower2 size={40} />}
      <span>{icon || 'No image'}</span>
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
      {items.some((p) => p.provider === '10ML') && <Credit />}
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
          <div className="sub">
            {[p.concentration, p.family].filter(Boolean).join('  ·  ') || 'Details unavailable'}
          </div>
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
      <span
        className="rating"
        aria-label={p.rating ? 'Community rating ' + p.rating : 'Community rating unavailable'}
      >
        <Star size={15} />
        {p.rating ?? '—'}
      </span>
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
export function Metrics({ p, entry }: { p: Perfume; entry?: Entry }) {
  return (
    <>
      <h2>Profile</h2>
      <dl>
        {[
          ['Family', p.family],
          ['Secondary family', p.secondary],
          ['Classification', p.gender],
          ['Season', p.seasons.map(label).join(', ')],
          ['Time & occasion', p.times.map(label).join(', ')],
          ['Community score', p.rating && p.rating + ' / 5'],
          ['Reviews', p.reviews],
          ['My rating', entry?.rating ? entry.rating + ' / 5' : null],
        ].map(([a, b]) => (
          <div key={a}>
            <dt>{a}</dt>
            <dd>{b ?? 'Unavailable'}</dd>
          </div>
        ))}
      </dl>
      <h3>Accords</h3>
      {p.accords?.length ? (
        <div className="flow">
          {p.accords.map((x) => (
            <span key={x} className="tag">
              {label(x)}
            </span>
          ))}
        </div>
      ) : (
        <p>Accords unavailable.</p>
      )}
      {!!p.traits.length && <p>Source descriptors · {p.traits.map(label).join(', ')}</p>}
      <h3>Performance</h3>
      {(['longevity', 'projection', 'sillage'] as const).map((k) => (
        <div className="level" key={k}>
          <span>{label(k)}</span>
          {p[k] ? (
            <>
              <meter min="0" max="5" value={p[k]} aria-label={k} />
              {p[k]} / 5
            </>
          ) : (
            <span>Unavailable</span>
          )}
        </div>
      ))}
      <p>
        {p.provider} ·{' '}
        {p.provider === '10ML'
          ? 'Editorial profile. Performance values are provider estimates.'
          : 'These are source descriptions.'}{' '}
        Unavailable values are left blank or marked with a dash.
      </p>
    </>
  )
}
