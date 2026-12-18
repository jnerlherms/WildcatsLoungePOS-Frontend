import { createContext, useContext, useMemo, useReducer } from 'react'
import { isPastry, unitPrice } from '../lib/format'

const CartContext = createContext(null)

// Pastries are stock-tracked by the backend, so never allow more than what is in stock.
const cap = (p) => (isPastry(p) ? Math.max(p.stock ?? 0, 0) : 99)

function reducer(state, a) {
  switch (a.type) {
    case 'add': {
      const key = [a.product.id, a.size || '', a.options || ''].join('|')
      const found = state.find((i) => i.key === key)
      if (found) {
        return state.map((i) =>
          i.key === key ? { ...i, quantity: Math.min(i.quantity + a.quantity, cap(i.product)) } : i,
        )
      }
      return [
        ...state,
        {
          key,
          product: a.product,
          size: a.size,
          options: a.options,
          quantity: Math.min(a.quantity, cap(a.product)),
          unit: unitPrice(a.product, a.size, a.options),
        },
      ]
    }
    case 'qty':
      return state.map((i) =>
        i.key === a.key ? { ...i, quantity: Math.min(Math.max(1, a.quantity), cap(i.product)) } : i,
      )
    case 'remove':
      return state.filter((i) => i.key !== a.key)
    case 'clear':
      return []
    default:
      return state
  }
}

export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(reducer, [])

  const value = useMemo(() => {
    const sum = items.reduce((s, i) => s + i.unit * i.quantity, 0)
    return {
      items,
      add: (product, { size, options, quantity = 1 } = {}) =>
        dispatch({ type: 'add', product, size, options, quantity }),
      setQty: (key, quantity) => dispatch({ type: 'qty', key, quantity }),
      remove: (key) => dispatch({ type: 'remove', key }),
      clear: () => dispatch({ type: 'clear' }),
      total: Math.round(sum * 100) / 100,
      count: items.reduce((s, i) => s + i.quantity, 0),
      hasDrinks: items.some((i) => !isPastry(i.product)),
    }
  }, [items])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export const useCart = () => useContext(CartContext)
