import { Button, StatusBadge } from './ui'
import { peso, timeOf } from '../lib/format'

const terminal = ['COMPLETED', 'VOIDED', 'EXPIRED']

export default function OrderCard({ order, onPay, onPayOnline, onReady, onComplete, onVoid, onView }) {
  const items = order.items || []
  const count = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
  const canVoid = !terminal.includes(order.status)

  return (
    <article className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <button
            onClick={onView}
            className="text-lg font-extrabold text-maroon-800 hover:underline"
          >
            {order.orderNumber}
          </button>
          <div className="text-sm text-stone-600">{order.customerName || 'Walk-in'}</div>
          <div className="mt-1 text-xs text-stone-400">
            {timeOf(order.createdAt)} · {order.orderType || 'DINE_IN'} · {order.paymentMethod || '—'}
          </div>
        </div>
        <div className="text-right">
          <StatusBadge status={order.status} />
          <div className="mt-2 text-lg font-bold text-maroon-700">{peso(order.totalAmount)}</div>
          <div className="text-xs text-stone-500">{count} item{count === 1 ? '' : 's'}</div>
        </div>
      </div>

      {items.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-sm">
          {items.slice(0, 3).map((item) => (
            <li key={item.id || `${item.productId}-${item.size}`} className="flex justify-between gap-2">
              <span className="truncate">
                <b>{item.quantity}×</b> {item.productName}
                {item.size ? ` · ${item.size}` : ''}
              </span>
              <span className="font-semibold">{peso(item.subtotal)}</span>
            </li>
          ))}
          {items.length > 3 && (
            <li className="text-xs text-stone-500">+{items.length - 3} more</li>
          )}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="ghost" onClick={onView}>
          Details
        </Button>
        {order.status === 'PENDING_PAYMENT' && (
          <>
            <Button variant="gold" onClick={onPay}>
              Pay cash
            </Button>
            <Button variant="ghost" onClick={onPayOnline}>
              Upload receipt
            </Button>
          </>
        )}
        {order.status === 'PAID' && (
          <Button onClick={onReady}>Notify ready</Button>
        )}
        {order.status === 'READY' && (
          <Button onClick={onComplete}>Complete</Button>
        )}
        {canVoid && (
          <Button variant="danger" onClick={onVoid}>
            Void
          </Button>
        )}
      </div>
    </article>
  )
}
