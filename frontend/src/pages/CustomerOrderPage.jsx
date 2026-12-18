import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, streamUrl } from '../lib/api'
import { useCart } from '../context/CartContext'
import { useMenu } from '../hooks/useMenu'
import { useToast } from '../context/ToastContext'
import { Button, Spinner } from '../components/ui'
import ProductGrid from '../components/ProductGrid'
import CartPanel from '../components/CartPanel'
import OptionsModal from '../components/OptionsModal'
import CustomerCheckoutModal from '../components/CustomerCheckoutModal'
import OrderTracker from '../components/OrderTracker'
import { needsOptions } from '../lib/format'

const CLIENT_ID_KEY = 'pos_customer_client_id'
const SESSION_KEY = 'pos_menu_session_id'
const ORDER_IDS_KEY = 'pos_order_ids'

function loadClientId() {
  try {
    const saved = localStorage.getItem(CLIENT_ID_KEY)
    if (saved) return saved
    const generated = window.crypto?.randomUUID?.() || `client-${Date.now()}-${Math.random()}`
    localStorage.setItem(CLIENT_ID_KEY, generated)
    return generated
  } catch {
    return `client-${Date.now()}-${Math.random()}`
  }
}

function loadSavedOrderIds() {
  try {
    const raw = localStorage.getItem(ORDER_IDS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export default function CustomerOrderPage() {
  const cart = useCart()
  const { categories, products, loading, error, reload: reloadMenu } = useMenu()
  const toast = useToast()
  const [clientId] = useState(loadClientId)
  const [sessionId, setSessionId] = useState(() => {
    try {
      return localStorage.getItem(SESSION_KEY) || ''
    } catch {
      return ''
    }
  })
  const sessionRef = useRef(sessionId)
  const [savedIds, setSavedIds] = useState(loadSavedOrderIds)
  const savedIdsRef = useRef(savedIds)
  const [orders, setOrders] = useState([])
  const [activeId, setActiveId] = useState(() => loadSavedOrderIds()[0] || null)
  const [optionProduct, setOptionProduct] = useState(null)
  const [checkout, setCheckout] = useState(false)

  useEffect(() => {
    sessionRef.current = sessionId
  }, [sessionId])

  useEffect(() => {
    savedIdsRef.current = savedIds
    try {
      localStorage.setItem(ORDER_IDS_KEY, JSON.stringify(savedIds))
    } catch {}
  }, [savedIds])

  const openSession = useCallback(
    async (existing = sessionRef.current) => {
      try {
        const response = await api.openMenuSession(existing || undefined)
        if (response?.sessionId) {
          sessionRef.current = response.sessionId
          setSessionId(response.sessionId)
          try {
            localStorage.setItem(SESSION_KEY, response.sessionId)
          } catch {}
          return response.sessionId
        }
      } catch (e) {
        toast.error(e.message)
      }
      return ''
    },
    [toast],
  )

  const reloadOrders = useCallback(async () => {
    const ids = savedIdsRef.current
    if (ids.length === 0) {
      setOrders([])
      return
    }
    const results = await Promise.allSettled(ids.map((id) => api.order(id)))
    const kept = []
    const found = []
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        kept.push(ids[index])
        found.push(result.value)
      }
    })
    setOrders(found)
    if (kept.length !== ids.length) setSavedIds(kept)
  }, [])

  useEffect(() => {
    openSession()
  }, [openSession])

  useEffect(() => {
    const timer = setInterval(() => openSession(), 10 * 60 * 1000)
    return () => clearInterval(timer)
  }, [openSession])

  useEffect(() => {
    reloadOrders()
  }, [reloadOrders])

  useEffect(() => {
    const source = new EventSource(streamUrl('customer'))
    const onUpdate = (event) => {
      let data
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }
      if (typeof data === 'number') {
        reloadOrders()
        return
      }
      const updates = Array.isArray(data) ? data : [data]
      const saved = savedIdsRef.current.map(Number)
      const relevant = updates.some((order) => saved.includes(Number(order.id)))
      if (!relevant) return
      setOrders((previous) => {
        const byId = new Map(previous.map((order) => [Number(order.id), order]))
        updates.forEach((order) => {
          if (saved.includes(Number(order.id))) byId.set(Number(order.id), order)
        })
        return [...byId.values()].sort((a, b) => Number(b.id) - Number(a.id))
      })
    }
    source.addEventListener('orders-updated', onUpdate)
    return () => {
      source.removeEventListener('orders-updated', onUpdate)
      source.close()
    }
  }, [reloadOrders])

  const pickProduct = (product) => {
    if (needsOptions(product)) {
      setOptionProduct(product)
      return
    }
    cart.add(product)
    toast.success(`${product.name} added`)
  }

  const confirmOptions = (choice) => {
    cart.add(optionProduct, choice)
    toast.success(`${optionProduct.name} added`)
    setOptionProduct(null)
  }

  const placeOrder = useCallback(
    async (details) => {
      const payload = {
        ...details,
        clientId,
        items: cart.items.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          size: item.size,
          options: item.options,
        })),
      }
      const submit = (session) => api.createOrder(payload, session)
      let created
      try {
        created = await submit(sessionRef.current)
      } catch (e) {
        if (e.status === 403 || /menu session/i.test(e.message)) {
          created = await submit(await openSession(''))
        } else {
          throw e
        }
      }
      const next = [created.id, ...savedIdsRef.current.filter((id) => id !== created.id)].slice(
        0,
        10,
      )
      setSavedIds(next)
      setOrders((previous) => [created, ...previous.filter((order) => order.id !== created.id)])
      setActiveId(created.id)
      cart.clear()
      toast.success(`${created.orderNumber} placed`)
    },
    [cart, clientId, openSession, toast],
  )

  const activeOrder = useMemo(
    () => orders.find((order) => order.id === activeId) || null,
    [orders, activeId],
  )

  return (
    <main className="min-h-screen bg-cream-100">
      <header className="bg-maroon-800 text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <div>
            <div className="text-xl font-extrabold tracking-wide">Wildcats Lounge</div>
            <div className="text-xs text-gold-300">Order from your table</div>
          </div>
          <a href="/pos" className="text-sm text-gold-300 hover:underline">
            Staff portal
          </a>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6">
        {activeOrder ? (
          <OrderTracker
            orders={orders}
            activeOrder={activeOrder}
            onSelect={setActiveId}
            onNewOrder={() => setActiveId(null)}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm lg:col-span-2">
              <div className="mb-4">
                <h1 className="text-2xl font-extrabold text-maroon-800">Our menu</h1>
                <p className="text-sm text-stone-500">Choose your favorites and pay at the counter.</p>
              </div>
              {error && (
                <div className="mb-3 flex items-center justify-between rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  <span>{error}</span>
                  <Button variant="ghost" onClick={reloadMenu}>
                    Retry
                  </Button>
                </div>
              )}
              {loading ? (
                <Spinner className="mx-auto my-12" />
              ) : (
                <ProductGrid categories={categories} products={products} onPick={pickProduct} />
              )}
            </section>
            <aside>
              <CartPanel onCheckout={() => setCheckout(true)} />
            </aside>
          </div>
        )}
      </div>

      {optionProduct && (
        <OptionsModal
          product={optionProduct}
          onConfirm={confirmOptions}
          onClose={() => setOptionProduct(null)}
        />
      )}
      {checkout && (
        <CustomerCheckoutModal
          items={cart.items}
          total={cart.total}
          onClose={() => setCheckout(false)}
          onConfirm={placeOrder}
        />
      )}
    </main>
  )
}
