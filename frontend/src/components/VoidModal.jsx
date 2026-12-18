import { useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Button, Field, Modal, inputCls } from './ui'

// Managers void instantly. Everyone else sends a void request that a manager must approve.
export default function VoidModal({ order, onClose, onDone }) {
  const { user, isManager } = useAuth()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      if (isManager) {
        await api.voidOrder(order.id)
        toast.success(`Order ${order.orderNumber} voided`)
      } else {
        await api.requestVoid(order.id, { reason: reason.trim(), requestedBy: user.name })
        toast.success('Void request sent to a manager')
      }
      onDone()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`${isManager ? 'Void' : 'Request void for'} ${order.orderNumber}`} onClose={onClose}>
      <div className="space-y-4">
        {isManager ? (
          <p className="text-sm text-stone-600">
            This cancels the order immediately and restores pastry stock.
          </p>
        ) : (
          <Field label="Reason (required)">
            <textarea
              className={inputCls}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        )}
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button
          variant="danger"
          className="w-full"
          disabled={busy || (!isManager && !reason.trim())}
          onClick={submit}
        >
          {isManager ? 'Void order' : 'Send request'}
        </Button>
      </div>
    </Modal>
  )
}
