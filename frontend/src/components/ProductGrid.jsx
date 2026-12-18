import { useMemo, useState } from 'react'
import { Choice, inputCls } from './ui'
import { isPastry, peso } from '../lib/format'

const iconFor = (p) =>
  p.category?.categoryType === 'PASTRY' ? '🥐' : p.category?.categoryType === 'ADDON' ? '➕' : '☕'

function ProductCard({ p, onPick }) {
  const soldOut = isPastry(p) && (p.stock ?? 0) <= 0
  return (
    <button
      disabled={soldOut}
      onClick={() => onPick(p)}
      className="flex flex-col rounded-xl border border-stone-200 bg-white p-3 text-left shadow-sm transition hover:border-maroon-500 hover:shadow disabled:opacity-40"
    >
      <span className="text-2xl">{iconFor(p)}</span>
      <span className="mt-2 flex-1 text-sm font-semibold leading-tight">{p.name}</span>
      <span className="mt-2 flex items-center justify-between text-sm">
        <b className="text-maroon-700">{peso(p.price)}</b>
        {isPastry(p) && (
          <span className="text-xs text-stone-500">{soldOut ? 'Sold out' : `${p.stock} left`}</span>
        )}
      </span>
    </button>
  )
}

export default function ProductGrid({ categories, products, onPick }) {
  const [cat, setCat] = useState('ALL')
  const [q, setQ] = useState('')

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase()
    return products.filter(
      (p) =>
        p.active !== false &&
        (cat === 'ALL' || p.category?.id === cat) &&
        p.name.toLowerCase().includes(term),
    )
  }, [products, cat, q])

  return (
    <div className="space-y-3">
      <input
        className={inputCls}
        placeholder="Search menu…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Choice active={cat === 'ALL'} onClick={() => setCat('ALL')}>
          All
        </Choice>
        {categories.map((c) => (
          <Choice key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>
            {c.name}
          </Choice>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="py-10 text-center text-stone-500">No items found.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((p) => (
            <ProductCard key={p.id} p={p} onPick={onPick} />
          ))}
        </div>
      )}
    </div>
  )
}
