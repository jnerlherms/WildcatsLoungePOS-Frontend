import { useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Button, Choice, Field, Modal, inputCls } from './ui'
import { peso } from '../lib/format'

const BILLS = [20, 50, 100, 200, 500, 1000]

export default function PayCashModal({ order, onClose, onDone }) {
  const { user } = useAuth()
  const toast = useToast()
  const total = Number(order.totalAmount || 0)
  const [tendered, setTendered] = useState(String(total))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const paid = Number(tendered)
  const change = paid - total
  const quick = [total, ...BILLS.filter((bill) => bill > total).slice(0, 3)]

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      await api.payCash(order.id, { amountPaid: paid, staff1: user.name })
      toast.success(`${order.orderNumber} paid · change ${peso(change)}`)
      onDone()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Pay ${order.orderNumber}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-lg bg-maroon-50 p-3 text-center">
          <div className="text-xs uppercase text-stone-500">Amount due</div>
          <div className="text-3xl font-extrabold text-maroon-700">{peso(total)}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {quick.map((value) => (
            <Choice
              key={value}
              active={paid === value}
              onClick={() => setTendered(String(value))}
            >
              {value === total ? 'Exact' : peso(value)}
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
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button className="w-full" disabled={busy || paid < total} onClick={submit}>
          {busy ? 'Processing…' : 'Confirm payment'}
        </Button>
      </div>
    </Modal>
  )
}
