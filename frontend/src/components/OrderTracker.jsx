import { Button, StatusBadge } from './ui'
import { peso, timeOf } from '../lib/format'

const INFO = {
  PENDING_PAYMENT: {
    title: 'Pay at the counter',
    description: 'Show this order number to the cashier within 15 minutes.',
    tone: 'bg-amber-50 text-amber-900',
  },
  PAID: {
    title: 'Payment confirmed',
    description: 'The barista is preparing your order.',
    tone: 'bg-blue-50 text-blue-900',
  },
  READY: {
    title: 'Your order is ready!',
    description: 'Please claim it at the pickup counter.',
    tone: 'bg-emerald-50 text-emerald-900',
  },
  COMPLETED: {
    title: 'Order completed',
    description: 'Thank you for visiting Wildcats Lounge.',
    tone: 'bg-stone-100 text-stone-800',
  },
  VOIDED: {
    title: 'Order cancelled',
    description: 'Please ask the cashier if you need assistance.',
    tone: 'bg-red-50 text-red-800',
  },
  EXPIRED: {
    title: 'Order expired',
    description: 'Payment was not completed in time. Please place a new order.',
    tone: 'bg-red-50 text-red-800',
  },
}

export default function OrderTracker({ orders, activeOrder, onSelect, onNewOrder }) {
  const info = INFO[activeOrder.status] || INFO.COMPLETED

  return (
    <section className="rounded-xl border border-gold-400 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-stone-500">Your order</div>
          <h2 className="text-2xl font-extrabold text-maroon-800">{activeOrder.orderNumber}</h2>
          <div className="text-xs text-stone-500">Placed {timeOf(activeOrder.createdAt)}</div>
        </div>
        <StatusBadge status={activeOrder.status} />
      </div>

      <div className={`mt-4 rounded-lg p-3 ${info.tone}`}>
        <div className="font-bold">{info.title}</div>
        <div className="text-sm">{info.description}</div>
      </div>

      <ul className="mt-4 divide-y divide-stone-100 text-sm">
        {(activeOrder.items || []).map((item) => (
          <li key={item.id || `${item.productId}-${item.size}`} className="flex justify-between py-2">
            <span>
              <b>{item.quantity}×</b> {item.productName}
              {item.size ? ` · ${item.size}` : ''}
              {item.options ? ` · ${item.options}` : ''}
            </span>
            <span className="font-semibold">{peso(item.subtotal)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex justify-between border-t border-stone-200 pt-3 text-lg font-extrabold text-maroon-700">
        <span>Total</span>
        <span>{peso(activeOrder.totalAmount)}</span>
      </div>

      {orders.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {orders.map((order) => (
            <Button
              key={order.id}
              variant={order.id === activeOrder.id ? 'primary' : 'ghost'}
              onClick={() => onSelect(order.id)}
            >
              {order.orderNumber}
            </Button>
          ))}
        </div>
      )}

      <Button variant="ghost" className="mt-4 w-full" onClick={onNewOrder}>
        Place another order
      </Button>
    </section>
  )
}
