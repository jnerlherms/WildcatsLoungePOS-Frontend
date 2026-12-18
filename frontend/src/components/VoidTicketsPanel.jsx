import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Button } from './ui'
import { timeOf } from '../lib/format'

// Manager-only list of pending void requests.
export default function VoidTicketsPanel({ onChanged }) {
  const { user } = useAuth()
  const toast = useToast()
  const [tickets, setTickets] = useState([])

  const load = useCallback(() => {
    api.voidTickets('PENDING').then(setTickets).catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [load])

  if (tickets.length === 0) return null

  const decide = async (fn, message) => {
    try {
      await fn()
      toast.success(message)
      load()
      onChanged()
    } catch (e) {
      toast.error(e.message)
    }
  }

  return (
    <section className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4">
      <h2 className="font-bold text-amber-900">Pending void requests ({tickets.length})</h2>
      {tickets.map((t) => (
        <div
          key={t.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 text-sm"
        >
          <div>
            <div className="font-semibold">
              {t.orderNumber} · {t.customerName || 'Walk-in'}
            </div>
            <div className="text-stone-600">
              “{t.reason}” — {t.requestedBy} at {timeOf(t.requestedAt)}
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="danger"
              onClick={() => decide(() => api.approveVoid(t.id, user.name), 'Void approved')}
            >
              Approve
            </Button>
            <Button
              variant="ghost"
              onClick={() => decide(() => api.rejectVoid(t.id, user.name), 'Void rejected')}
            >
              Reject
            </Button>
          </div>
        </div>
      ))}
    </section>
  )
}
