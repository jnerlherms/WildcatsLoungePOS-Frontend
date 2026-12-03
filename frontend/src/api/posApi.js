export const BACKEND_BASE = "http://localhost:8080";
const API_BASE = `${BACKEND_BASE}/api`;
const SESSION_KEYS = ["pos_manager_session", "pos_staff_session"];

function readSessionToken() {
  for (const key of SESSION_KEYS) {
    try {
      const session = JSON.parse(localStorage.getItem(key) || "null");
      if (session?.token) return session.token;
    } catch {
      continue;
    }
  }
  return "";
}

function isLoginPath(path) {
  return path.includes("/staff-users/login") || path.includes("/staff-users/manager-login");
}

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? { ...options.headers }
    : { "Content-Type": "application/json", ...options.headers };
  const authToken = readSessionToken();

  if (authToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && authToken && !isLoginPath(path)) {
    window.dispatchEvent(new CustomEvent("pos-auth-expired", { detail: { path } }));
  }

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(data?.message || `Request failed (${response.status})`);
  }

  return data;
}

export const posApi = {
  // Categories
  getCategories: () => request("/categories"),
  createCategory: (payload) =>
    request("/categories", { method: "POST", body: JSON.stringify(payload) }),
  updateCategory: (id, payload) =>
    request(`/categories/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteCategory: (id) => request(`/categories/${id}`, { method: "DELETE" }),

  // Products
  getProducts: (search = "", categoryId = "") => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (categoryId) params.set("categoryId", categoryId);
    const qs = params.toString();
    return request(`/products${qs ? `?${qs}` : ""}`);
  },
  createProduct: (payload) =>
    request("/products", { method: "POST", body: JSON.stringify(payload) }),
  updateProduct: (id, payload) =>
    request(`/products/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: "DELETE" }),

  // Orders
  getOrders: (status = "") => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return request(`/orders${qs}`);
  },
  getOrdersPage: (page = 0, size = 10) => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("size", String(size));
    return request(`/orders?${params.toString()}`);
  },
  getOrderDashboard: (date = "") => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request(`/orders/dashboard${qs}`);
  },
  getOrderById: (id) => request(`/orders/${id}`),
  createCounterSale: (payload) =>
    request("/orders/counter-sale", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createOrder: (payload) =>
    request("/orders", { method: "POST", body: JSON.stringify(payload) }),
  payCash: (id, amountPaid, cashierName) =>
    request(`/orders/${id}/pay-cash`, {
      method: "POST",
      body: JSON.stringify({ amountPaid, cashierName }),
    }),
  payOnline: (id, receiptFile, amountPaid, cashierName) => {
    const formData = new FormData();
    formData.append("receipt", receiptFile);
    if (amountPaid !== undefined && amountPaid !== null && amountPaid !== "") {
      formData.append("amountPaid", String(amountPaid));
    }
    if (cashierName) formData.append("cashierName", cashierName);
    return request(`/orders/${id}/pay-online`, {
      method: "POST",
      body: formData,
    });
  },
  notifyOrder: (id, baristaName) =>
    request(`/orders/${id}/notify?baristaName=${encodeURIComponent(baristaName || "")}`, {
      method: "POST",
    }),
  completeOrder: (id, baristaName) =>
    request(`/orders/${id}/complete?baristaName=${encodeURIComponent(baristaName || "")}`, {
      method: "POST",
    }),
  voidOrder: (id) => request(`/orders/${id}/void`, { method: "POST" }),

  // Void Tickets
  getVoidTickets: (status = "") => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return request(`/void-tickets${qs}`);
  },
  requestVoid: (orderId, reason, requestedBy = "") =>
    request(`/void-tickets/orders/${orderId}`, {
      method: "POST",
      body: JSON.stringify({ reason, requestedBy }),
    }),
  approveVoidTicket: (id, reviewedBy = "") =>
    request(`/void-tickets/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ requestedBy: reviewedBy }),
    }),
  rejectVoidTicket: (id, reviewedBy = "") =>
    request(`/void-tickets/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ requestedBy: reviewedBy }),
    }),
  cancelVoidTicket: (id) =>
    request(`/void-tickets/${id}/cancel`, { method: "POST" }),
  cleanupUnpaidOrders: () =>
    request("/orders/cleanup-unpaid", { method: "POST" }),
  getSalesSummary: (date = "") => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request(`/orders/summary${qs}`);
  },
  getSalesSummaryRange: (startDate, endDate) => {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    return request(`/orders/summary?${params.toString()}`);
  },

  // Staff Schedule
  getShifts: (date = "") => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request(`/shifts${qs}`);
  },
  getWeekShifts: (startDate, endDate) => {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const qs = params.toString();
    return request(`/shifts${qs ? `?${qs}` : ""}`);
  },
  getAllShifts: () => request("/shifts/all"),
  getActiveShifts: () => request("/shifts/active"),
  createShift: (payload) =>
    request("/shifts", { method: "POST", body: JSON.stringify(payload) }),
  updateShift: (id, payload) =>
    request(`/shifts/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  loadMockSchedule: () => request("/shifts/mock", { method: "POST" }),
  deleteShift: (id) => request(`/shifts/${id}`, { method: "DELETE" }),
  getAttendance: (date = "") => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request(`/shifts/attendance${qs}`);
  },
  getAttendanceHistory: (startDate, endDate) => {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const qs = params.toString();
    return request(`/shifts/attendance/history${qs ? `?${qs}` : ""}`);
  },
  clockIn: (payload) =>
    request("/shifts/attendance/clock-in", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  clockOut: (payload) =>
    request("/shifts/attendance/clock-out", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  overrideClockIn: (payload) =>
    request("/shifts/override/clock-in", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  overrideClockOut: (payload) =>
    request("/shifts/override/clock-out", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  overrideAttendance: (id, payload) =>
    request(`/shifts/override/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteAttendance: (id) =>
    request(`/shifts/override/${id}`, {
      method: "DELETE",
    }),
  getDutyOverrides: () => request("/shifts/override/duty"),
  setDutyOverride: (payload) =>
    request("/shifts/override/duty", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  clearDutyOverrides: () =>
    request("/shifts/override/duty", {
      method: "DELETE",
    }),
  loginStaffUser: (payload) =>
    request("/staff-users/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  loginManagerStaffUser: (payload) =>
    request("/staff-users/manager-login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  validateManagerSession: () => request("/staff-users/session"),
  logoutManagerSession: () =>
    request("/staff-users/logout", { method: "POST" }),

  // QR Menu Access
  getQrToken: () => request("/qr"),
  verifyQrToken: (token) =>
    request(`/qr/verify?token=${encodeURIComponent(token || "")}`),
  regenerateQrToken: () => request("/qr/regenerate", { method: "POST" }),
};

