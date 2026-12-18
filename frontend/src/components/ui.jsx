import { useEffect } from 'react'

export const inputCls =
  'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-maroon-600 focus:outline-none focus:ring-2 focus:ring-maroon-100'

const variants = {
  primary: 'bg-maroon-700 text-white hover:bg-maroon-800',
  gold: 'bg-gold-500 text-maroon-900 hover:bg-gold-400',
  ghost: 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
}

export function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    />
  )
}

export function Spinner({ className = '' }) {
  return (
    <div
      className={`h-6 w-6 animate-spin rounded-full border-2 border-maroon-700 border-t-transparent ${className}`}
    />
  )
}

export function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Spinner />
    </div>
  )
}

export function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onMouseDown={onClose}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-maroon-800">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-2xl leading-none text-stone-400 hover:text-stone-700"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

const statusStyles = {
  PENDING_PAYMENT: 'bg-amber-100 text-amber-800',
  PAID: 'bg-blue-100 text-blue-800',
  READY: 'bg-emerald-100 text-emerald-800',
  COMPLETED: 'bg-stone-200 text-stone-700',
  VOIDED: 'bg-red-100 text-red-700',
  EXPIRED: 'bg-red-100 text-red-700',
}

export function StatusBadge({ status }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyles[status] || 'bg-stone-100 text-stone-600'}`}
    >
      {status?.replaceAll('_', ' ')}
    </span>
  )
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-500">
        {label}
      </span>
      {children}
    </label>
  )
}

export function Choice({ active, children, ...props }) {
  return (
    <button
      type="button"
      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
        active
          ? 'border-maroon-700 bg-maroon-700 text-white'
          : 'border-stone-300 bg-white text-stone-700 hover:border-maroon-500'
      }`}
      {...props}
    >
      {children}
    </button>
  )
}
