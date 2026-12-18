import { useCallback, useEffect, useRef, useState } from 'react'
import { api, streamUrl } from '../lib/api'

export function useOrders(status) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const reloadRef = useRef(() => {})

  const load = useCallback(async () => {
    setError('')
    try {
      setOrders(await api.orders(status))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    reloadRef.current = load
  }, [load])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const source = new EventSource(streamUrl('staff'))
    const onUpdate = () => reloadRef.current()
    source.addEventListener('orders-updated', onUpdate)
    return () => {
      source.removeEventListener('orders-updated', onUpdate)
      source.close()
    }
  }, [])

  return { orders, loading, error, reload: load }
}
