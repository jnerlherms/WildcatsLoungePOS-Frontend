import { useState } from 'react'
import { Button, Choice, Field, Modal, inputCls } from './ui'
import { peso } from '../lib/format'

export default function CustomerCheckoutModal({ items, total, onClose, onConfirm }) {
  const [name, setName] = useState('')
  const [orderType, setOrderType] = useState('DINE_IN')
  const [payment, setPayment] = useState('CASH')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!name.trim()) {
      setError('Please enter your name so the barista can call you.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onConfirm({ customerName: name.trim(), orderType, paymentMethod: payment })
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Checkout" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Name for the barista">
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
          />
        </Field>

        <Field label="Order type">
          <div className="flex gap-2">
            <Choice active={orderType === 'DINE_IN'} onClick={() => setOrderType('DINE_IN')}>
              Dine in
            </Choice>
            <Choice active={orderType === 'TAKE_OUT'} onClick={() => setOrderType('TAKE_OUT')}>
              Take out
            </Choice>
          </div>
        </Field>

        <Field label="Payment">
          <div className="flex gap-2">
            <Choice active={payment === 'CASH'} onClick={() => setPayment('CASH')}>
              Pay at counter
            </Choice>
            <Choice active={payment === 'ONLINE'} onClick={() => setPayment('ONLINE')}>
              Online
            </Choice>
          </div>
        </Field>

        <div className="rounded-lg bg-stone-50 p-3">
          <div className="mb-2 text-xs font-bold uppercase text-stone-500">Your order</div>
          <ul className="space-y-1 text-sm">
            {items.map((item) => (
              <li key={item.key} className="flex justify-between gap-2">
                <span>
                  {item.quantity}× {item.product.name}
                  {item.size ? ` · ${item.size}` : ''}
                </span>
                <span className="font-semibold">{peso(item.unit * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-stone-200 pt-3 text-lg font-extrabold text-maroon-700">
            <span>Total</span>
            <span>{peso(total)}</span>
          </div>
        </div>

        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button className="w-full" disabled={busy} onClick={submit}>
          {busy ? 'Placing order…' : 'Place order'}
        </Button>
      </div>
    </Modal>
  )
}
