import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Button, Field, inputCls } from '../components/ui'

const ROLES = ['CASHIER', 'BARISTA', 'MANAGER', 'ADMIN']

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', role: 'CASHIER', pin: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/pos" replace />

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login({ name: form.name.trim(), role: form.role, pin: form.pin })
      navigate('/pos', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-maroon-900 to-maroon-700 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
        <div className="text-center">
          <div className="text-4xl">🐾</div>
          <h1 className="text-2xl font-extrabold text-maroon-800">Wildcats Lounge</h1>
          <p className="text-sm text-stone-500">Staff sign in</p>
        </div>

        <Field label="Name">
          <input className={inputCls} value={form.name} onChange={set('name')} required autoFocus />
        </Field>
        <Field label="Role">
          <select className={inputCls} value={form.role} onChange={set('role')}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="PIN">
          <input
            className={inputCls}
            type="password"
            inputMode="numeric"
            pattern="\d{4,8}"
            title="4 to 8 digits"
            value={form.pin}
            onChange={set('pin')}
            required
          />
        </Field>

        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <Link to="/order" className="block text-center text-sm text-maroon-700 hover:underline">
          Customer ordering page →
        </Link>
      </form>
    </div>
  )
}
