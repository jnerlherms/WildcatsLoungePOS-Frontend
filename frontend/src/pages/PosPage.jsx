import { useMenu } from '../hooks/useMenu'
import { useToast } from '../context/ToastContext'
import ProductGrid from '../components/ProductGrid'
import { Button, Spinner } from '../components/ui'

export default function PosPage() {
  const { categories, products, loading, error, reload } = useMenu()
  const toast = useToast()

  if (loading) return <Spinner className="mx-auto mt-20" />
  if (error)
    return (
      <div className="mt-20 space-y-3 text-center">
        <p className="text-red-700">{error}</p>
        <Button onClick={reload}>Retry</Button>
      </div>
    )

  return (
    <ProductGrid
      categories={categories}
      products={products}
      onPick={(p) => toast.info(`${p.name} selected`)}
    />
  )
}
