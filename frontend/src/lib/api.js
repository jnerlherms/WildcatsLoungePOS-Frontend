const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/$/, '')
const TOKEN_KEY = 'wl_token'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn
}

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY)

export const streamUrl = (kind) => `${BASE}/api/stream/${kind}`
export const assetUrl = (u) => (!u ? null : /^https?:/i.test(u) ? u : BASE + u)

const qs = (params = {}) => {
  const p = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.append(k, v)
  })
  const s = p.toString()
  return s ? `?${s}` : ''
}

async function request(path, { method = 'GET', body, form, headers = {}, auth = true } = {}) {
  const h = { ...headers }
  const token = getToken()
  if (auth && token) h.Authorization = `Bearer ${token}`

  let payload
  if (form) {
    payload = form // the browser sets the multipart boundary itself
  } else if (body !== undefined) {
    h['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(BASE + path, { method, headers: h, body: payload })
  } catch {
    throw new ApiError('Cannot reach the server. Is the backend running?', 0)
  }

  if (res.status === 204) return null
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }

  if (!res.ok) {
    if (res.status === 401 && token && auth && !path.endsWith('/login')) onUnauthorized()
    const message =
      data?.message || (typeof data === 'string' && data) || `Request failed (${res.status})`
    throw new ApiError(message, res.status)
  }
  return data
}

export const api = {
  // ---- auth
  login: (body) => request('/api/staff-users/login', { method: 'POST', body, auth: false }),
  session: () => request('/api/staff-users/staff-session'),

  // ---- categories & products
  categories: () => request('/api/categories'),
  createCategory: (body) => request('/api/categories', { method: 'POST', body }),
  updateCategory: (id, body) => request(`/api/categories/${id}`, { method: 'PUT', body }),
  deleteCategory: (id) => request(`/api/categories/${id}`, { method: 'DELETE' }),
  products: (params) => request('/api/products' + qs(params)),
  createProduct: (body) => request('/api/products', { method: 'POST', body }),
  updateProduct: (id, body) => request(`/api/products/${id}`, { method: 'PUT', body }),
  deleteProduct: (id) => request(`/api/products/${id}`, { method: 'DELETE' }),

  // ---- orders
  orders: (status) => request('/api/orders' + qs({ status })),
  order: (id) => request(`/api/orders/${id}`),
  dashboard: (date) => request('/api/orders/dashboard' + qs({ date })),
  summary: (params) => request('/api/orders/summary' + qs(params)),
  cleanupUnpaid: () => request('/api/orders/cleanup-unpaid', { method: 'POST' }),
  counterSale: (payload, receipt) => {
    const form = new FormData()
    // The backend reads "payload" as JSON, so it must be sent as a JSON blob part.
    form.append('payload', new Blob([JSON.stringify(payload)], { type: 'application/json' }))
    if (receipt) form.append('receipt', receipt)
    return request('/api/orders/counter-sale', { method: 'POST', form })
  },
  payCash: (id, body) => request(`/api/orders/${id}/pay-cash`, { method: 'POST', body }),
  payOnline: (id, receipt, amountPaid, staff1) => {
    const form = new FormData()
    form.append('receipt', receipt)
    if (amountPaid) form.append('amountPaid', amountPaid)
    if (staff1) form.append('staff1', staff1)
    return request(`/api/orders/${id}/pay-online`, { method: 'POST', form })
  },
  notifyOrder: (id, staff2) => request(`/api/orders/${id}/notify` + qs({ staff2 }), { method: 'POST' }),
  completeOrder: (id, staff2) =>
    request(`/api/orders/${id}/complete` + qs({ staff2 }), { method: 'POST' }),
  voidOrder: (id) => request(`/api/orders/${id}/void`, { method: 'POST' }),

  // ---- void tickets
  voidTickets: (status) => request('/api/void-tickets' + qs({ status })),
  requestVoid: (orderId, body) =>
    request(`/api/void-tickets/orders/${orderId}`, { method: 'POST', body }),
  approveVoid: (id, reviewer) =>
    request(`/api/void-tickets/${id}/approve`, { method: 'POST', body: { requestedBy: reviewer } }),
  rejectVoid: (id, reviewer) =>
    request(`/api/void-tickets/${id}/reject`, { method: 'POST', body: { requestedBy: reviewer } }),

  // ---- customer self-ordering
  openMenuSession: (sessionId) =>
    request('/api/menu-session', {
      method: 'POST',
      headers: sessionId ? { 'X-Menu-Session': sessionId } : {},
      auth: false,
    }),
  createOrder: (body, sessionId) =>
    request('/api/orders', {
      method: 'POST',
      body,
      headers: { 'X-Menu-Session': sessionId },
      auth: false,
    }),
}
