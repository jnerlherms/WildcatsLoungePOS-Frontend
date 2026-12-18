import { useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { useToast } from '../context/ToastContext'
import { Button, Choice, Field, Modal, inputCls } from './ui'
import { peso } from '../lib/format'

const BILLS = [20, 50, 100, 200, 500, 1000]

export default function CheckoutModal({ onClose, onDone }) {
  const { user } = useAuth()
  const cart = useCart()
  const toast = useToast()

  const [orderType, setOrderType] = useState('DINE_IN')
  const [customerName, setCustomerName] = useState('')
  const [method, setMethod] = useState('CASH')
  const [tendered, setTendered] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const total = cart.total
  const paid = Number(tendered)
  const change = paid - total
  const quick = [total, ...BILLS.filter((b) => b > total).slice(0, 3)]

  const nameOk = !cart.hasDrinks || customerName.trim().length > 0
  const payOk = method === 'CASH' ? paid >= total : !!receipt
  const canSubmit = nameOk && payOk && !busy

  const submit = async () => {
    setError('')
    setBusy(true)
    try {
      const payload = {
        items: cart.items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
          size: i.size,
          options: i.options,
        })),
        staff1: user.name,
        customerName: customerName.trim(),
        orderType,
        paymentMethod: method,
        amountPaid: method === 'CASH' ? paid : undefined,
      }
      const orders = await api.counterSale(payload, method === 'ONLINE' ? receipt : null)
      const numbers = orders.map((o) => o.orderNumber).join(', ')
      toast.success(method === 'CASH' ? `Paid ${numbers} · change ${peso(change)}` : `Paid ${numbers}`)
      cart.clear()
      onDone?.()
      onClose()
    } catch (e) {
      setError(
        e.message.includes('staff member')
          ? `${e.message} Ask a manager to add you to today's shift schedule.`
          : e.message,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Checkout" onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-lg bg-maroon-50 p-3 text-center">
          <div className="text-xs uppercase text-stone-500">Amount due</div>
          <div className="text-3xl font-extrabold text-maroon-700">{peso(total)}</div>
        </div>

        <div className="flex gap-2">
          <Choice active={orderType === 'DINE_IN'} onClick={() => setOrderType('DINE_IN')}>
            Dine in
          </Choice>
          <Choice active={orderType === 'TAKE_OUT'} onClick={() => setOrderType('TAKE_OUT')}>
            Take out
          </Choice>
        </div>

        <Field label={cart.hasDrinks ? 'Customer name (required for drinks)' : 'Customer name (optional)'}>
          <input
            className={inputCls}
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
          />
        </Field>

        <div className="flex gap-2">
          <Choice active={method === 'CASH'} onClick={() => setMethod('CASH')}>
            💵 Cash
          </Choice>
          <Choice active={method === 'ONLINE'} onClick={() => setMethod('ONLINE')}>
            📱 QR / Online
          </Choice>
        </div>

        {method === 'CASH' ? (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {quick.map((v) => (
                <Choice key={v} active={paid === v} onClick={() => setTendered(String(v))}>
                  {v === total ? 'Exact' : peso(v)}
                </Choice>
              ))}
            </div>
            <Field label="Cash received">
              <input
                className={inputCls}
                type="number"
                min="0"
                step="0.01"
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
              />
            </Field>
            {paid >= total && (
              <p className="text-sm font-semibold text-emerald-700">Change: {peso(change)}</p>
            )}
          </div>
        ) : (
          <Field label="Payment receipt photo (required)">
            <input
              className={inputCls}
              type="file"
              accept="image/*"
              onChange={(e) => setReceipt(e.target.files[0] || null)}
            />
          </Field>
        )}

        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <Button className="w-full" disabled={!canSubmit} onClick={submit}>
          {busy ? 'Processing…' : 'Confirm payment'}
        </Button>
      </div>
    </Modal>
  )
}
