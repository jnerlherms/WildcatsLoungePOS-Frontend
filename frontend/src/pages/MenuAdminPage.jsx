import { useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useMenu } from '../hooks/useMenu'
import { useToast } from '../context/ToastContext'
import { Button, Modal, Spinner, inputCls } from '../components/ui'
import CategoryForm from '../components/CategoryForm'
import ProductForm from '../components/ProductForm'
import { peso } from '../lib/format'

export default function MenuAdminPage() {
  const { categories, products, loading, error, reload } = useMenu()
  const toast = useToast()
  const [editor, setEditor] = useState(null)
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products.filter((product) => {
      const matchesText =
        !term ||
        `${product.name} ${product.sku || ''}`.toLowerCase().includes(term)
      const matchesCategory =
        !categoryId || String(product.category?.id || '') === categoryId
      return matchesText && matchesCategory
    })
  }, [products, search, categoryId])

  const remove = async (kind, id) => {
    try {
      if (kind === 'category') await api.deleteCategory(id)
      else await api.deleteProduct(id)
      toast.success(`${kind === 'category' ? 'Category' : 'Product'} deleted`)
      reload()
    } catch (e) {
      toast.error(e.message)
    }
  }

  const saved = () => {
    setEditor(null)
    reload()
  }

  if (loading) return <Spinner className="mx-auto mt-20" />
  if (error)
    return (
      <div className="mt-20 space-y-3 text-center">
        <p className="text-red-700">{error}</p>
        <Button onClick={reload}>Retry</Button>
      </div>
    )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-maroon-800">Menu administration</h1>
          <p className="text-sm text-stone-500">Manage categories, products, prices and options</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => setEditor({ kind: 'category' })}>
            Add category
          </Button>
          <Button onClick={() => setEditor({ kind: 'product' })}>Add product</Button>
        </div>
      </div>

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-bold text-maroon-800">Categories</h2>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((category) => {
            const count = products.filter(
              (product) => String(product.category?.id || '') === String(category.id),
            ).length
            return (
              <div
                key={category.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 p-3"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{category.name}</div>
                  <div className="text-xs text-stone-500">
                    {category.categoryType || 'DRINK'} · {count} item{count === 1 ? '' : 's'} · order{' '}
                    {category.sortOrder ?? 0}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    variant="ghost"
                    onClick={() => setEditor({ kind: 'category', value: category })}
                  >
                    Edit
                  </Button>
                  <Button variant="danger" onClick={() => remove('category', category.id)}>
                    Delete
                  </Button>
                </div>
              </div>
            )
          })}
          {categories.length === 0 && (
            <p className="text-sm text-stone-500">No categories yet.</p>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-bold text-maroon-800">Products</h2>
          <div className="flex flex-wrap gap-2">
            <input
              className={`${inputCls} max-w-[220px]`}
              placeholder="Search products…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className={`${inputCls} max-w-[220px]`}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase text-stone-400">
              <tr>
                <th className="py-2">Product</th>
                <th className="py-2">Category</th>
                <th className="py-2">Price</th>
                <th className="py-2">Options</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((product) => (
                <tr key={product.id}>
                  <td className="py-2">
                    <div className="font-semibold">{product.name}</div>
                    <div className="text-xs text-stone-400">{product.sku || 'No SKU'}</div>
                  </td>
                  <td className="py-2">{product.category?.name || '—'}</td>
                  <td className="py-2 font-semibold">{peso(product.price)}</td>
                  <td className="py-2 text-xs text-stone-500">
                    {[
                      product.customizable && 'custom',
                      product.sizeOption && 'size',
                      product.temperatureOption && 'temp',
                      product.sweetnessOption && 'sweet',
                      product.addon && 'addon',
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-bold ${
                        product.active
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {product.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-2">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        onClick={() => setEditor({ kind: 'product', value: product })}
                      >
                        Edit
                      </Button>
                      <Button variant="danger" onClick={() => remove('product', product.id)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="py-8 text-center text-sm text-stone-500">No products found.</p>
          )}
        </div>
      </section>

      {editor?.kind === 'category' && (
        <Modal
          title={editor.value ? 'Edit category' : 'New category'}
          onClose={() => setEditor(null)}
        >
          <CategoryForm
            category={editor.value}
            onSaved={saved}
            onClose={() => setEditor(null)}
          />
        </Modal>
      )}
      {editor?.kind === 'product' && (
        <Modal title={editor.value ? 'Edit product' : 'New product'} onClose={() => setEditor(null)} wide>
          <ProductForm
            product={editor.value}
            categories={categories}
            onSaved={saved}
            onClose={() => setEditor(null)}
          />
        </Modal>
      )}
    </div>
  )
}
