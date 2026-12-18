import { useState } from 'react'
import { api } from '../lib/api'
import { useToast } from '../context/ToastContext'
import { Button, Field, inputCls } from './ui'

const num = (value) => (value === '' || value === null || value === undefined ? null : Number(value))
const str = (value) => (value === null || value === undefined ? '' : String(value))

function Check({ label, checked, onChange }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="h-4 w-4 accent-maroon-700"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  )
}

export default function ProductForm({ product, categories, onSaved, onClose }) {
  const toast = useToast()
  const [form, setForm] = useState({
    sku: str(product?.sku),
    name: str(product?.name),
    price: str(product?.price),
    stock: str(product?.stock ?? 999999),
    active: product?.active !== false,
    customizable: Boolean(product?.customizable),
    sizeOption: product?.sizeOption !== false,
    temperatureOption: product?.temperatureOption !== false,
    sweetnessOption: product?.sweetnessOption !== false,
    sizeOptionsJson: str(product?.sizeOptionsJson),
    temperatureOptionsJson: str(product?.temperatureOptionsJson),
    sweetnessOptionsJson: str(product?.sweetnessOptionsJson),
    mediumAddon: str(product?.mediumAddon),
    largeAddon: str(product?.largeAddon),
    hotPrice: str(product?.hotPrice),
    icedPrice: str(product?.icedPrice),
    categoryId: str(product?.category?.id),
    addon: Boolean(product?.addon),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))
  const text = (key) => (e) => set(key, e.target.value)

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      const payload = {
        sku: form.sku.trim() || null,
        name: form.name.trim(),
        price: num(form.price),
        stock: num(form.stock),
        active: form.active,
        customizable: form.customizable,
        sizeOption: form.sizeOption,
        temperatureOption: form.temperatureOption,
        sweetnessOption: form.sweetnessOption,
        sizeOptionsJson: form.sizeOptionsJson.trim() || null,
        temperatureOptionsJson: form.temperatureOptionsJson.trim() || null,
        sweetnessOptionsJson: form.sweetnessOptionsJson.trim() || null,
        mediumAddon: num(form.mediumAddon),
        largeAddon: num(form.largeAddon),
        hotPrice: num(form.hotPrice),
        icedPrice: num(form.icedPrice),
        categoryId: num(form.categoryId),
        addon: form.addon,
      }
      if (product) await api.updateProduct(product.id, payload)
      else await api.createProduct(payload)
      toast.success(product ? 'Product updated' : 'Product created')
      onSaved()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <input className={inputCls} value={form.name} onChange={text('name')} required />
        </Field>
        <Field label="SKU">
          <input className={inputCls} value={form.sku} onChange={text('sku')} />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Base price">
          <input
            className={inputCls}
            type="number"
            min="0"
            step="0.01"
            value={form.price}
            onChange={text('price')}
          />
        </Field>
        <Field label="Stock">
          <input
            className={inputCls}
            type="number"
            min="0"
            value={form.stock}
            onChange={text('stock')}
          />
        </Field>
        <Field label="Category">
          <select
            className={inputCls}
            value={form.categoryId}
            onChange={text('categoryId')}
            disabled={form.addon}
          >
            <option value="">None</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name} ({category.categoryType})
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-stone-50 p-3">
        <Check label="Active" checked={form.active} onChange={(v) => set('active', v)} />
        <Check
          label="Customizable"
          checked={form.customizable}
          onChange={(v) => set('customizable', v)}
        />
        <Check label="Add-on item" checked={form.addon} onChange={(v) => set('addon', v)} />
        <Check label="Size" checked={form.sizeOption} onChange={(v) => set('sizeOption', v)} />
        <Check
          label="Temperature"
          checked={form.temperatureOption}
          onChange={(v) => set('temperatureOption', v)}
        />
        <Check
          label="Sweetness"
          checked={form.sweetnessOption}
          onChange={(v) => set('sweetnessOption', v)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Size options JSON">
          <textarea
            className={inputCls}
            rows="2"
            placeholder='["Regular","Medium","Large"]'
            value={form.sizeOptionsJson}
            onChange={text('sizeOptionsJson')}
          />
        </Field>
        <Field label="Temperature options JSON">
          <textarea
            className={inputCls}
            rows="2"
            placeholder='["Hot","Iced"]'
            value={form.temperatureOptionsJson}
            onChange={text('temperatureOptionsJson')}
          />
        </Field>
        <Field label="Sweetness options JSON">
          <textarea
            className={inputCls}
            rows="2"
            placeholder='["0%","50%","100%"]'
            value={form.sweetnessOptionsJson}
            onChange={text('sweetnessOptionsJson')}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Medium add-on">
            <input
              className={inputCls}
              type="number"
              min="0"
              step="0.01"
              value={form.mediumAddon}
              onChange={text('mediumAddon')}
            />
          </Field>
          <Field label="Large add-on">
            <input
              className={inputCls}
              type="number"
              min="0"
              step="0.01"
              value={form.largeAddon}
              onChange={text('largeAddon')}
            />
          </Field>
          <Field label="Hot price">
            <input
              className={inputCls}
              type="number"
              min="0"
              step="0.01"
              value={form.hotPrice}
              onChange={text('hotPrice')}
            />
          </Field>
          <Field label="Iced price">
            <input
              className={inputCls}
              type="number"
              min="0"
              step="0.01"
              value={form.icedPrice}
              onChange={text('icedPrice')}
            />
          </Field>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button className="flex-1" disabled={busy || !form.name.trim()} onClick={submit}>
          {busy ? 'Saving…' : 'Save product'}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
