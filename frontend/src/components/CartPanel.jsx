import { useCart } from '../context/CartContext'
import { Button } from './ui'
import { peso } from '../lib/format'

export default function CartPanel({ onCheckout }) {
  const cart = useCart()

  return (
    <div className="flex h-full max-h-[70vh] flex-col rounded-xl border border-stone-200 bg-white shadow-sm lg:max-h-none">
      <div className="flex items-center justify-between border-b border-stone-200 p-3">
        <h2 className="font-bold text-maroon-800">Current order ({cart.count})</h2>
        {cart.items.length > 0 && (
          <button onClick={cart.clear} className="text-xs text-red-600 hover:underline">
            Clear
          </button>
        )}
      </div>

      <ul className="min-h-0 flex-1 divide-y divide-stone-100 overflow-y-auto">
        {cart.items.length === 0 && (
          <li className="p-6 text-center text-sm text-stone-400">Tap an item to add it.</li>
        )}
        {cart.items.map((i) => (
          <li key={i.key} className="p-3">
            <div className="flex justify-between gap-2">
              <div>
                <div className="text-sm font-semibold">{i.product.name}</div>
                {(i.size || i.options) && (
                  <div className="text-xs capitalize text-stone-500">
                    {[i.size?.toLowerCase(), i.options].filter(Boolean).join(' • ')}
                  </div>
                )}
                <div className="text-xs text-stone-500">{peso(i.unit)} each</div>
              </div>
              <div className="text-sm font-bold">{peso(i.unit * i.quantity)}</div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                className="h-7 w-7 rounded border border-stone-300"
                onClick={() => cart.setQty(i.key, i.quantity - 1)}
              >
                −
              </button>
              <span className="w-6 text-center text-sm">{i.quantity}</span>
              <button
                className="h-7 w-7 rounded border border-stone-300"
                onClick={() => cart.setQty(i.key, i.quantity + 1)}
              >
                +
              </button>
              <button
                className="ml-auto text-xs text-red-600 hover:underline"
                onClick={() => cart.remove(i.key)}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="space-y-3 border-t border-stone-200 p-3">
        <div className="flex justify-between text-lg font-extrabold">
          <span>Total</span>
          <span className="text-maroon-700">{peso(cart.total)}</span>
        </div>
        <Button variant="gold" className="w-full" disabled={!cart.items.length} onClick={onCheckout}>
          Checkout
        </Button>
      </div>
    </div>
  )
}
