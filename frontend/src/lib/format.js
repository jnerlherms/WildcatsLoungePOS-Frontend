export const peso = (n) =>
  '₱' +
  Number(n || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export const timeOf = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })
    : '—'

export const todayISO = () => {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Roles come from the backend as a comma separated string, e.g. "CASHIER,MANAGER"
export const hasRole = (roles, target) =>
  (roles || '').split(',').some((r) => r.trim().toUpperCase() === target)

export const isManagerRole = (roles) => hasRole(roles, 'MANAGER') || hasRole(roles, 'ADMIN')

export const isPastry = (p) => p?.category?.categoryType === 'PASTRY'

function parseList(json) {
  try {
    const v = JSON.parse(json)
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function labels(json, fallback) {
  const list = parseList(json)
    .map((o) => (typeof o === 'string' ? o : o?.name || o?.label))
    .filter(Boolean)
  return list.length ? list : fallback
}

// [{ name, mode: 'ADDON' | 'BASE', amount }]
export function sizeChoices(p) {
  if (!p.customizable || p.sizeOption === false) return []
  const parsed = parseList(p.sizeOptionsJson)
    .map((o) =>
      typeof o === 'string'
        ? { name: o, mode: 'ADDON', amount: '0' }
        : { name: o?.name, mode: String(o?.mode || 'ADDON').toUpperCase(), amount: o?.amount ?? '' },
    )
    .filter((o) => o.name)
  if (parsed.length) return parsed
  return [
    { name: 'REGULAR', mode: 'ADDON', amount: '0' },
    { name: 'MEDIUM', mode: 'ADDON', amount: String(p.mediumAddon ?? 15) },
    { name: 'LARGE', mode: 'ADDON', amount: String(p.largeAddon ?? 30) },
  ]
}

export const temperatureChoices = (p) =>
  p.temperatureOption !== false && (p.customizable || p.hotPrice != null || p.icedPrice != null)
    ? labels(p.temperatureOptionsJson, ['Hot', 'Iced'])
    : []

export const sweetnessChoices = (p) =>
  p.customizable && p.sweetnessOption !== false
    ? labels(p.sweetnessOptionsJson, ['0%', '25%', '50%', '75%', '100%'])
    : []

export const needsOptions = (p) =>
  sizeChoices(p).length + temperatureChoices(p).length + sweetnessChoices(p).length > 0

// Mirrors the backend price rules so the cart total matches what the server computes.
export function unitPrice(p, size, options) {
  let base = Number(p.price)
  const temp = (options || '')
    .split(/[•,]/)
    .map((s) => s.trim().toLowerCase())
    .find((t) => t === 'hot' || t === 'iced')
  if (temp === 'iced' && p.icedPrice != null) base = Number(p.icedPrice)
  if (temp === 'hot' && p.hotPrice != null) base = Number(p.hotPrice)

  const choice = sizeChoices(p).find(
    (s) => s.name.toLowerCase() === String(size || '').toLowerCase(),
  )
  if (!choice) return base
  const amount = parseFloat(choice.amount)
  if (choice.mode === 'BASE') return Number.isNaN(amount) ? base : amount
  return base + (Number.isNaN(amount) ? 0 : amount)
}
