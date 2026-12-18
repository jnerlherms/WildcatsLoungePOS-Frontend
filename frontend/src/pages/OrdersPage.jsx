import { useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useOrders } from '../hooks/useOrders'
import { Button, Choice, Spinner, inputCls } from '../components/ui'
import OrderCard from '../components/OrderCard'
import OrderDetailsModal from '../components/OrderDetailsModal'
import PayCashModal from '../components/PayCashModal'
import PayOnlineModal from '../components/PayOnlineModal'
import VoidModal from '../components/VoidModal'
import VoidTicketsPanel from '../components/VoidTicketsPanel'

const TABS = [
  ['ALL', 'All'],
  ['PENDING_PAYMENT', 'Pending payment'],
  ['PAID', 'Paid'],
  ['READY', 'Ready'],
  ['COMPLETED', 'Completed'],
]

export default function OrdersPage() {
  const { user, isManager } = useAuth()
  const toast = useToast()
  const [tab, setTab] = useState('ALL')
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState(null)
  const [pay, setPay] = useState(null)
  const [payOnline, setPayOnline] = useState(null)
  const [voiding, setVoiding] = useState(null)
  const { orders, loading, error, reload } = useOrders(tab === 'ALL' ? undefined : tab)

  const shown = useMemo(() => {
    const term = query.trim().toLowerCase()
    return orders.filter((order) =>
      `${order.orderNumber} ${order.customerName || ''}`.toLowerCase().includes(term),
    )
  }, [orders, query])

  const act = async (fn, message) => {
    try {
      await fn()
      toast.success(message)
      reload()
    } catch (e) {
      toast.error(e.message)
    }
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-maroon-800">Orders</h1>
          <p className="text-sm text-stone-500">Live queue · {orders.length} order(s)</p>
        </div>
        <input
          className={`${inputCls} max-w-xs`}
          placeholder="Search order or customer…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {isManager && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <VoidTicketsPanel onChanged={reload} />
          <Button
            variant="ghost"
            onClick={() => act(() => api.cleanupUnpaid(), 'Expired unpaid orders checked')}
          >
            Expire unpaid
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {TABS.map(([value, label]) => (
          <Choice key={value} active={tab === value} onClick={() => setTab(value)}>
            {label}
          </Choice>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="py-12 text-center text-stone-500">No orders found.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onView={() => setDetail(order)}
              onPay={() => setPay(order)}
              onPayOnline={() => setPayOnline(order)}
              onReady={() =>
                act(
                  () => api.notifyOrder(order.id, user.name),
                  `${order.orderNumber} sent to barista`,
                )
              }
              onComplete={() =>
                act(
                  () => api.completeOrder(order.id, user.name),
                  `${order.orderNumber} completed`,
                )
              }
              onVoid={() => setVoiding(order)}
            />
          ))}
        </div>
      )}

      {detail && <OrderDetailsModal order={detail} onClose={() => setDetail(null)} />}
      {pay && (
        <PayCashModal order={pay} onClose={() => setPay(null)} onDone={reload} />
      )}
      {payOnline && (
        <PayOnlineModal
          order={payOnline}
          onClose={() => setPayOnline(null)}
          onDone={reload}
        />
      )}
      {voiding && (
        <VoidModal order={voiding} onClose={() => setVoiding(null)} onDone={reload} />
      )}
    </div>
  )
}
