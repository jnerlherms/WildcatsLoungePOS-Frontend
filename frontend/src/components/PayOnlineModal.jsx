import { useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Button, Field, Modal, inputCls } from './ui'
import { peso } from '../lib/format'

export default function PayOnlineModal({ order, onClose, onDone }) {
  const { user } = useAuth()
  const toast = useToast()
  const [receipt, setReceipt] = useState(null)
  const [amount, setAmount] = useState(String(order.totalAmount || ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!receipt) {
      setError('Please attach the payment receipt.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.payOnline(order.id, receipt, amount || undefined, user?.name)
      toast.success(`${order.orderNumber} marked as paid`)
      onDone()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Online payment · ${order.orderNumber}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-lg bg-maroon-50 p-3 text-center">
          <div className="text-xs uppercase text-stone-500">Amount due</div>
          <div className="text-3xl font-extrabold text-maroon-700">{peso(order.totalAmount)}</div>
        </div>
        <Field label="Receipt image or PDF">
          <input
            className={inputCls}
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => setReceipt(e.target.files?.[0] || null)}
          />
        </Field>
        <Field label="Amount paid (optional)">
          <input
            className={inputCls}
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button className="w-full" disabled={busy} onClick={submit}>
          {busy ? 'Uploading…' : 'Confirm online payment'}
        </Button>
      </div>
    </Modal>
  )
}
