import { useState } from 'react'
import { api } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { Button, Choice, Field, inputCls } from './ui'

const TYPES = ['DRINK', 'PASTRY', 'ADDON']

export default function CategoryForm({ category, onSaved, onClose }) {
  const toast = useToast()
  const [form, setForm] = useState({
    name: category?.name || '',
    description: category?.description || '',
    categoryType: category?.categoryType || 'DRINK',
    sortOrder: String(category?.sortOrder ?? 0),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        categoryType: form.categoryType,
        sortOrder: Number(form.sortOrder || 0),
      }
      if (category) await api.updateCategory(category.id, payload)
      else await api.createCategory(payload)
      toast.success(category ? 'Category updated' : 'Category created')
      onSaved()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Field label="Name">
        <input className={inputCls} value={form.name} onChange={set('name')} required />
      </Field>
      <Field label="Description">
        <input className={inputCls} value={form.description} onChange={set('description')} />
      </Field>
      <Field label="Type">
        <div className="flex flex-wrap gap-2">
          {TYPES.map((type) => (
            <Choice
              key={type}
              active={form.categoryType === type}
              onClick={() => setForm({ ...form, categoryType: type })}
            >
              {type}
            </Choice>
          ))}
        </div>
      </Field>
      <Field label="Sort order">
        <input
          className={inputCls}
          type="number"
          value={form.sortOrder}
          onChange={set('sortOrder')}
        />
      </Field>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button className="flex-1" disabled={busy || !form.name.trim()} onClick={submit}>
          {busy ? 'Saving…' : 'Save category'}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
