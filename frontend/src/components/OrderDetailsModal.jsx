import { assetUrl } from '../lib/api'
import { peso, timeOf } from '../lib/format'
import { Modal, StatusBadge } from './ui'

export default function OrderDetailsModal({ order, onClose }) {
  const items = order.items || []

  return (
    <Modal title={order.orderNumber} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={order.status} />
          <div className="text-xs text-stone-500">Placed {timeOf(order.createdAt)}</div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-lg bg-stone-50 p-3 text-sm sm:grid-cols-3">
          <div>
            <div className="text-xs uppercase text-stone-400">Customer</div>
            <div className="font-semibold">{order.customerName || 'Walk-in'}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-stone-400">Type</div>
            <div className="font-semibold">{order.orderType || '—'}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-stone-400">Payment</div>
            <div className="font-semibold">{order.paymentMethod || '—'}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-stone-400">Cashier</div>
            <div className="font-semibold">{order.staff1 || '—'}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-stone-400">Barista</div>
            <div className="font-semibold">{order.staff2 || '—'}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-stone-400">Source</div>
            <div className="font-semibold">{order.orderSource || '—'}</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-stone-400">
              <tr>
                <th className="py-2">Item</th>
                <th className="py-2">Qty</th>
                <th className="py-2">Price</th>
                <th className="py-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((item) => (
                <tr key={item.id || `${item.productId}-${item.size}`}>
                  <td className="py-2">
                    <div className="font-semibold">{item.productName}</div>
                    {item.size && <div className="text-xs text-stone-500">{item.size}</div>}
                    {item.options && <div className="text-xs text-stone-500">{item.options}</div>}
                  </td>
                  <td className="py-2">{item.quantity}</td>
                  <td className="py-2">{peso(item.unitPrice)}</td>
                  <td className="py-2 text-right font-semibold">{peso(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-1 border-t border-stone-200 pt-3 text-sm">
          <div className="flex justify-between">
            <span className="text-stone-500">Amount paid</span>
            <span>{peso(order.amountPaid)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Change</span>
            <span>{peso(order.changeAmount)}</span>
          </div>
          <div className="flex justify-between text-lg font-extrabold text-maroon-700">
            <span>Total</span>
            <span>{peso(order.totalAmount)}</span>
          </div>
        </div>

        {order.receiptImageUrl && (
          <div>
            <div className="mb-1 text-xs font-semibold uppercase text-stone-500">Receipt</div>
            <img
              src={assetUrl(order.receiptImageUrl)}
              alt="Payment receipt"
              className="max-h-64 w-full rounded-lg border border-stone-200 object-contain"
            />
          </div>
        )}
      </div>
    </Modal>
  )
}
