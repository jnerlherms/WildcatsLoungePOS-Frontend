import { useState } from 'react'
import { useMenu } from '../hooks/useMenu'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'
import { needsOptions } from '../lib/format'
import ProductGrid from '../components/ProductGrid'
import CartPanel from '../components/CartPanel'
import OptionsModal from '../components/OptionsModal'
import { Button, Spinner } from '../components/ui'

export default function PosPage() {
  const { categories, products, loading, error, reload } = useMenu()
  const cart = useCart()
  const toast = useToast()
  const [picked, setPicked] = useState(null)

  if (loading) return <Spinner className="mx-auto mt-20" />
  if (error)
    return (
      <div className="mt-20 space-y-3 text-center">
        <p className="text-red-700">{error}</p>
        <Button onClick={reload}>Retry</Button>
      </div>
    )

  const onPick = (p) => (needsOptions(p) ? setPicked(p) : cart.add(p))

  return (
    <div className="grid gap-4 lg:h-full lg:grid-cols-[1fr_22rem]">
      <div className="min-h-0 lg:overflow-y-auto">
        <ProductGrid categories={categories} products={products} onPick={onPick} />
      </div>
      <CartPanel onCheckout={() => toast.info('Checkout comes in the next commit')} />

      {picked && (
        <OptionsModal
          product={picked}
          onClose={() => setPicked(null)}
          onConfirm={(opts) => {
            cart.add(picked, opts)
            setPicked(null)
          }}
        />
      )}
    </div>
  )
}
