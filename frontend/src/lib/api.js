import { unitPrice } from './format'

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

const clone = (value) => JSON.parse(JSON.stringify(value))
const parseBody = (body) => {
  if (!body || typeof body !== 'object') return {}
  if (typeof body === 'string') {
    try {
      return JSON.parse(body)
    } catch {
      return {}
    }
  }
  return body
}

const OFFLINE_USER = {
  token: 'offline-demo-token',
  name: 'Demo Cashier',
  role: 'MANAGER',
}

const OFFLINE_CATEGORIES = [
  {
    id: 1,
    name: 'Coffee',
    description: 'Freshly brewed coffee',
    categoryType: 'DRINK',
    sortOrder: 1,
  },
  {
    id: 2,
    name: 'Pastries',
    description: 'Baked today',
    categoryType: 'PASTRY',
    sortOrder: 2,
  },
  {
    id: 3,
    name: 'Add-ons',
    description: 'Extras and syrups',
    categoryType: 'ADDON',
    sortOrder: 3,
  },
]

const OFFLINE_PRODUCTS = [
  {
    id: 1,
    sku: 'COFFEE-HOUSE',
    name: 'House Blend Coffee',
    price: 120,
    stock: 999999,
    active: true,
    customizable: true,
    sizeOption: true,
    temperatureOption: true,
    sweetnessOption: true,
    sizeOptionsJson: '["REGULAR","MEDIUM","LARGE"]',
    temperatureOptionsJson: '["Hot","Iced"]',
    sweetnessOptionsJson: '["0%","50%","100%"]',
    mediumAddon: 15,
    largeAddon: 30,
    hotPrice: 120,
    icedPrice: 135,
    category: OFFLINE_CATEGORIES[0],
    addon: false,
  },
  {
    id: 2,
    sku: 'COFFEE-LATTE',
    name: 'Café Latte',
    price: 150,
    stock: 999999,
    active: true,
    customizable: true,
    sizeOption: true,
    temperatureOption: true,
    sweetnessOption: true,
    sizeOptionsJson: '["REGULAR","MEDIUM","LARGE"]',
    temperatureOptionsJson: '["Hot","Iced"]',
    sweetnessOptionsJson: '["0%","50%","100%"]',
    mediumAddon: 20,
    largeAddon: 35,
    hotPrice: 150,
    icedPrice: 165,
    category: OFFLINE_CATEGORIES[0],
    addon: false,
  },
  {
    id: 3,
    sku: 'PASTRY-CROISSANT',
    name: 'Butter Croissant',
    price: 95,
    stock: 6,
    active: true,
    customizable: false,
    sizeOption: false,
    temperatureOption: false,
    sweetnessOption: false,
    sizeOptionsJson: '[]',
    temperatureOptionsJson: '[]',
    sweetnessOptionsJson: '[]',
    mediumAddon: 0,
    largeAddon: 0,
    hotPrice: null,
    icedPrice: null,
    category: OFFLINE_CATEGORIES[1],
    addon: false,
  },
  {
    id: 4,
    sku: 'COFFEE-MATCHA',
    name: 'Matcha Latte',
    price: 165,
    stock: 999999,
    active: true,
    customizable: true,
    sizeOption: true,
    temperatureOption: true,
    sweetnessOption: true,
    sizeOptionsJson: '["REGULAR","MEDIUM","LARGE"]',
    temperatureOptionsJson: '["Hot","Iced"]',
    sweetnessOptionsJson: '["0%","50%","100%"]',
    mediumAddon: 20,
    largeAddon: 35,
    hotPrice: 165,
    icedPrice: 180,
    category: OFFLINE_CATEGORIES[0],
    addon: false,
  },
  {
    id: 5,
    sku: 'ADDON-STRAWBERRY',
    name: 'Strawberry Syrup',
    price: 25,
    stock: 999999,
    active: true,
    customizable: false,
    sizeOption: false,
    temperatureOption: false,
    sweetnessOption: false,
    sizeOptionsJson: '[]',
    temperatureOptionsJson: '[]',
    sweetnessOptionsJson: '[]',
    mediumAddon: 0,
    largeAddon: 0,
    hotPrice: null,
    icedPrice: null,
    category: OFFLINE_CATEGORIES[2],
    addon: true,
  },
]

let offlineId = 1000
const nextId = () => offlineId++

function offlineItems(items) {
  return (items || []).map((item) => {
    const product = OFFLINE_PRODUCTS.find((p) => p.id === Number(item.productId))
    const unit = product ? unitPrice(product, item.size, item.options) : Number(item.unitPrice || 0)
    return {
      id: nextId(),
      productId: item.productId,
      productName: product?.name || item.productName || 'Menu item',
      size: item.size || null,
      options: item.options || null,
      unitPrice: unit,
      quantity: Number(item.quantity || 1),
      subtotal: Math.round(unit * Number(item.quantity || 1) * 100) / 100,
    }
  })
}

function offlineOrder(body, status = 'PENDING_PAYMENT') {
  const items = offlineItems(body.items)
  const total = items.reduce((sum, item) => sum + item.subtotal, 0)
  const now = new Date()
  const paid = !['PENDING_PAYMENT', 'EXPIRED', 'VOIDED'].includes(status)
  return {
    id: nextId(),
    orderNumber: `ORD-${String(now.getTime()).slice(-6)}`,
    customerName: body.customerName || 'Walk-in',
    createdAt: now.toISOString(),
    paidAt: paid ? now.toISOString() : null,
    prepareAfter: null,
    completedAt: status === 'COMPLETED' ? now.toISOString() : null,
    staff1: body.staff1 || OFFLINE_USER.name,
    staff2: null,
    totalAmount: Math.round(total * 100) / 100,
    amountPaid: paid ? Math.round(total * 100) / 100 : 0,
    changeAmount: 0,
    paymentMethod: body.paymentMethod || 'CASH',
    orderType: body.orderType || 'DINE_IN',
    orderSource: body.orderSource || 'ONLINE',
    receiptImageUrl: null,
    status,
    clientId: body.clientId || 'offline-client',
    items,
  }
}

function seedOfflineOrders() {
  const now = Date.now()
  const samples = [
    {
      customerName: 'Ana',
      status: 'PENDING_PAYMENT',
      paymentMethod: 'CASH',
      orderType: 'DINE_IN',
      items: [{ productId: 1, quantity: 1, size: 'REGULAR', options: 'Hot • 100% sweet' }],
      age: 2,
    },
    {
      customerName: 'Ben',
      status: 'PAID',
      paymentMethod: 'ONLINE',
      orderType: 'TAKE_OUT',
      items: [{ productId: 2, quantity: 2, size: 'MEDIUM', options: 'Iced • 50% sweet' }],
      age: 6,
    },
    {
      customerName: 'Cara',
      status: 'READY',
      paymentMethod: 'CASH',
      orderType: 'DINE_IN',
      items: [
        { productId: 4, quantity: 1, size: 'LARGE', options: 'Iced • 100% sweet' },
        { productId: 3, quantity: 1 },
      ],
      age: 12,
    },
    {
      customerName: 'Dino',
      status: 'COMPLETED',
      paymentMethod: 'CASH',
      orderType: 'DINE_IN',
      items: [{ productId: 1, quantity: 1, size: 'REGULAR', options: 'Hot • 0% sweet' }],
      age: 25,
    },
  ]
  return samples.map((sample, index) => {
    const order = offlineOrder(sample, sample.status)
    order.id = index + 1
    order.orderNumber = `ORD-DEMO${index + 1}`
    order.createdAt = new Date(now - sample.age * 60 * 1000).toISOString()
    return order
  })
}

let offlineOrders = seedOfflineOrders()
let offlineTickets = []
const offlineCategoryState = [...OFFLINE_CATEGORIES]
const offlineProductState = [...OFFLINE_PRODUCTS]

const paidStatuses = ['PAID', 'READY', 'COMPLETED']

function summaryFor(date) {
  const paid = offlineOrders.filter((order) => paidStatuses.includes(order.status))
  const cash = paid.filter((order) => order.paymentMethod === 'CASH')
  const online = paid.filter((order) => order.paymentMethod === 'ONLINE')
  const totals = new Map()
  paid.forEach((order) => {
    order.items.forEach((item) => {
      const current = totals.get(item.productName) || { productName: item.productName, quantitySold: 0, revenue: 0 }
      current.quantitySold += item.quantity
      current.revenue += item.subtotal
      totals.set(item.productName, current)
    })
  })
  return {
    date,
    totalPaidOrders: paid.length,
    completedOrders: offlineOrders.filter((order) => order.status === 'COMPLETED').length,
    awaitingBaristaOrders: offlineOrders.filter((order) => order.status === 'PAID').length,
    pendingPaymentOrders: offlineOrders.filter((order) => order.status === 'PENDING_PAYMENT').length,
    voidedOrExpiredOrders: offlineOrders.filter((order) => ['VOIDED', 'EXPIRED'].includes(order.status)).length,
    cashOrdersCount: cash.length,
    cashSalesTotal: cash.reduce((sum, order) => sum + order.totalAmount, 0),
    onlineOrdersCount: online.length,
    onlineSalesTotal: online.reduce((sum, order) => sum + order.totalAmount, 0),
    grossSalesTotal: paid.reduce((sum, order) => sum + order.totalAmount, 0),
    topItems: [...totals.values()].sort((a, b) => b.revenue - a.revenue),
  }
}

function offlineFallback(path, options = {}) {
  const [pathname, queryString = ''] = path.split('?')
  const method = options.method || 'GET'
  const body = parseBody(options.body)
  const headers = options.headers || {}
  const query = new URLSearchParams(queryString)
  const numberFrom = (pattern) => {
    const match = pathname.match(pattern)
    return match ? Number(match[1]) : null
  }

  if (pathname === '/api/staff-users/login') {
    return clone({ ...OFFLINE_USER, name: body.name || OFFLINE_USER.name, role: body.role || 'CASHIER' })
  }
  if (pathname === '/api/staff-users/staff-session') return clone(OFFLINE_USER)

  if (pathname === '/api/categories') {
    if (method === 'POST') {
      const category = { id: nextId(), sortOrder: 99, ...body }
      offlineCategoryState.push(category)
      return clone(category)
    }
    return clone(offlineCategoryState)
  }
  const categoryId = numberFrom(/^\/api\/categories\/(\d+)$/)
  if (categoryId !== null) {
    const index = offlineCategoryState.findIndex((category) => category.id === categoryId)
    if (method === 'DELETE') {
      if (index >= 0) offlineCategoryState.splice(index, 1)
      return null
    }
    if (index >= 0 && body.name) {
      offlineCategoryState[index] = { ...offlineCategoryState[index], ...body }
      return clone(offlineCategoryState[index])
    }
    return clone(offlineCategoryState[index] || {})
  }

  if (pathname === '/api/products') {
    if (method === 'POST') {
      const product = { id: nextId(), active: true, ...body }
      offlineProductState.push(product)
      return clone(product)
    }
    const search = (query.get('search') || '').toLowerCase()
    const categoryId = query.get('categoryId')
    return clone(
      offlineProductState.filter(
        (product) =>
          (!search || `${product.name} ${product.sku || ''}`.toLowerCase().includes(search)) &&
          (!categoryId || String(product.category?.id || '') === categoryId),
      ),
    )
  }
  const productId = numberFrom(/^\/api\/products\/(\d+)$/)
  if (productId !== null) {
    const index = offlineProductState.findIndex((product) => product.id === productId)
    if (method === 'DELETE') {
      if (index >= 0) offlineProductState.splice(index, 1)
      return null
    }
    if (index >= 0 && body.name) {
      offlineProductState[index] = { ...offlineProductState[index], ...body }
      return clone(offlineProductState[index])
    }
    return clone(offlineProductState[index] || {})
  }

  if (pathname === '/api/menu-session') {
    const sessionId = headers['X-Menu-Session'] || `offline-session-${nextId()}`
    const now = new Date()
    return clone({
      valid: true,
      sessionId,
      createdAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
    })
  }

  if (pathname === '/api/orders') {
    if (method === 'POST') {
      const order = offlineOrder(body)
      offlineOrders.unshift(order)
      return clone(order)
    }
    const status = query.get('status')
    const filtered = status ? offlineOrders.filter((order) => order.status === status) : offlineOrders
    if (query.has('page') || query.has('size')) {
      const page = Number(query.get('page') || 0)
      const size = Number(query.get('size') || 10)
      return clone({
        items: filtered.slice(page * size, page * size + size),
        page,
        size,
        totalItems: filtered.length,
        totalPages: Math.max(1, Math.ceil(filtered.length / size)),
      })
    }
    return clone(filtered)
  }
  if (pathname === '/api/orders/dashboard') {
    const date = query.get('date')
    return {
      awaitingPayment: offlineOrders.filter((order) => order.status === 'PENDING_PAYMENT').length,
      inBaristaQueue: offlineOrders.filter((order) => order.status === 'PAID').length,
      completedToday: offlineOrders.filter((order) => order.status === 'COMPLETED').length,
      collectedSalesToday: summaryFor(date).grossSalesTotal,
    }
  }
  if (pathname === '/api/orders/summary') {
    return clone(
      summaryFor(query.get('date') || query.get('startDate') || new Date().toISOString().slice(0, 10)),
    )
  }
  if (pathname === '/api/orders/cleanup-unpaid') return { expiredCount: 0 }
  if (pathname === '/api/orders/counter-sale') {
    const order = offlineOrder({ ...body, orderSource: 'COUNTER' }, 'PAID')
    offlineOrders.unshift(order)
    return [clone(order)]
  }

  const orderAction = pathname.match(/^\/api\/orders\/(\d+)\/(pay-cash|pay-online|notify|complete|void)$/)
  if (orderAction) {
    const order = offlineOrders.find((entry) => entry.id === Number(orderAction[1]))
    if (!order) throw new ApiError('Offline demo order not found.', 404)
    const action = orderAction[2]
    if (action === 'pay-cash' || action === 'pay-online') {
      const amount = Number(body.amountPaid || order.totalAmount)
      order.status = 'PAID'
      order.amountPaid = amount
      order.changeAmount = Math.round((amount - order.totalAmount) * 100) / 100
      order.paidAt = new Date().toISOString()
      if (action === 'pay-online') order.paymentMethod = 'ONLINE'
    } else if (action === 'notify') {
      order.status = 'READY'
      order.staff2 = body.staff2 || null
    } else if (action === 'complete') {
      order.status = 'COMPLETED'
      order.staff2 = body.staff2 || order.staff2 || null
      order.completedAt = new Date().toISOString()
    } else {
      order.status = 'VOIDED'
    }
    return clone(order)
  }

  const singleOrderId = numberFrom(/^\/api\/orders\/(\d+)$/)
  if (singleOrderId !== null) {
    const order = offlineOrders.find((entry) => entry.id === singleOrderId)
    if (!order) throw new ApiError('Offline demo order not found.', 404)
    return clone(order)
  }

  if (pathname === '/api/void-tickets') {
    const status = query.get('status')
    return clone(status ? offlineTickets.filter((ticket) => ticket.status === status) : offlineTickets)
  }
  const voidRequestId = numberFrom(/^\/api\/void-tickets\/orders\/(\d+)$/)
  if (voidRequestId !== null) {
    const order = offlineOrders.find((entry) => entry.id === voidRequestId)
    const ticket = {
      id: nextId(),
      orderId: voidRequestId,
      orderNumber: order?.orderNumber || `ORD-${voidRequestId}`,
      customerName: order?.customerName || 'Walk-in',
      reason: body.reason || '',
      requestedBy: body.requestedBy || OFFLINE_USER.name,
      requestedAt: new Date().toISOString(),
      status: 'PENDING',
      reviewedAt: null,
      reviewedBy: null,
      order: order ? clone(order) : null,
    }
    offlineTickets.unshift(ticket)
    return clone(ticket)
  }
  const voidReview = pathname.match(/^\/api\/void-tickets\/(\d+)\/(approve|reject)$/)
  if (voidReview) {
    const ticket = offlineTickets.find((entry) => entry.id === Number(voidReview[1]))
    if (!ticket) throw new ApiError('Offline demo void ticket not found.', 404)
    ticket.status = voidReview[2] === 'approve' ? 'APPROVED' : 'REJECTED'
    ticket.reviewedAt = new Date().toISOString()
    ticket.reviewedBy = body.requestedBy || OFFLINE_USER.name
    if (ticket.status === 'APPROVED') {
      const order = offlineOrders.find((entry) => entry.id === ticket.orderId)
      if (order) order.status = 'VOIDED'
    }
    return clone(ticket)
  }

  return null
}

async function request(path, { method = 'GET', body, form, headers = {}, auth = true } = {}) {
  const h = { ...headers }
  const token = getToken()
  if (auth && token) h.Authorization = `Bearer ${token}`

  let payload
  if (form) {
    payload = form
  } else if (body !== undefined) {
    h['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(BASE + path, { method, headers: h, body: payload })
  } catch {
    return offlineFallback(path, { method, body: payload, headers: h })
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
  login: (body) => request('/api/staff-users/login', { method: 'POST', body, auth: false }),
  session: () => request('/api/staff-users/staff-session'),

  categories: () => request('/api/categories'),
  createCategory: (body) => request('/api/categories', { method: 'POST', body }),
  updateCategory: (id, body) => request(`/api/categories/${id}`, { method: 'PUT', body }),
  deleteCategory: (id) => request(`/api/categories/${id}`, { method: 'DELETE' }),
  products: (params) => request('/api/products' + qs(params)),
  createProduct: (body) => request('/api/products', { method: 'POST', body }),
  updateProduct: (id, body) => request(`/api/products/${id}`, { method: 'PUT', body }),
  deleteProduct: (id) => request(`/api/products/${id}`, { method: 'DELETE' }),

  orders: (status) => request('/api/orders' + qs({ status })),
  order: (id) => request(`/api/orders/${id}`),
  dashboard: (date) => request('/api/orders/dashboard' + qs({ date })),
  summary: (params) => request('/api/orders/summary' + qs(params)),
  cleanupUnpaid: () => request('/api/orders/cleanup-unpaid', { method: 'POST' }),
  counterSale: (payload, receipt) => {
    const form = new FormData()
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

  voidTickets: (status) => request('/api/void-tickets' + qs({ status })),
  requestVoid: (orderId, body) =>
    request(`/api/void-tickets/orders/${orderId}`, { method: 'POST', body }),
  approveVoid: (id, reviewer) =>
    request(`/api/void-tickets/${id}/approve`, { method: 'POST', body: { requestedBy: reviewer } }),
  rejectVoid: (id, reviewer) =>
    request(`/api/void-tickets/${id}/reject`, { method: 'POST', body: { requestedBy: reviewer } }),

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
