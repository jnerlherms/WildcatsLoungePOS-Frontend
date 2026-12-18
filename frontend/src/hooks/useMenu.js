import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'

const bySort = (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.id - b.id

export function useMenu() {
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [c, p] = await Promise.all([api.categories(), api.products()])
      setCategories([...c].sort(bySort))
      setProducts(p)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { categories, products, loading, error, reload: load }
}
