export const BACKEND_BASE = `http://${window.location.hostname}:8080`;
const API_BASE = `${BACKEND_BASE}/api`;
const SESSION_KEYS = ["pos_manager_session", "pos_staff_session"];

function readSessionToken(path = "", method = "GET") {
  const m = String(method || "GET").toUpperCase();
  const wantsStaff = path.includes("/staff-users/staff-session") || path.includes("/staff-users/staff-logout");
  const wantsManager = path.includes("/staff-users/session") || path.includes("/staff-users/logout") || path.includes("/staff-users/manager-login");
  const isManagerProtected =
    wantsManager ||
    ((m !== "GET" && m !== "HEAD") && (
      path.startsWith("/categories") ||
      path.startsWith("/products") ||
      (path.startsWith("/shifts") && !path.startsWith("/shifts/attendance")) ||
      /\/void-tickets\/.*\/(approve|reject)/.test(path)
    ));
  const keys = wantsStaff
    ? ["pos_staff_session", "pos_manager_session"]
    : isManagerProtected
      ? ["pos_manager_session", "pos_staff_session"]
      : ["pos_staff_session", "pos_manager_session"];

  for (const key of keys) {
    try {
      const session = JSON.parse(localStorage.getItem(key) || "null");
      if (session?.token) return session.token;
    } catch {
      continue;
    }
  }
  return "";
}

function isAuthPath(path) {
  return path.includes("/staff-users/login")
    || path.includes("/staff-users/manager-login")
    || path.includes("/staff-users/staff-session");
}

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? { ...options.headers }
    : { "Content-Type": "application/json", ...options.headers };
  const authToken = readSessionToken(path, options.method);

  if (authToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch (err) {
    const msg = String(err?.message || "");
    if (err instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(msg)) {
      throw new Error("Cannot connect to server. Please check your network connection.");
    }
    throw err;
  }

  if (response.status === 401 && authToken && !isAuthPath(path)) {
    // Only dispatch auth-expired if this request used the staff session token
    // or if it specifically hit a manager-session endpoint.
    const isStaffReq = path.includes("/staff-users/staff-session") || path.includes("/staff-users/staff-logout") || (!path.includes("/staff-users/session") && !path.includes("/staff-users/logout") && !path.includes("/staff-users/manager-login") && readSessionToken(path, options.method) === JSON.parse(localStorage.getItem("pos_staff_session") || "null")?.token);
    if (isStaffReq) {
      window.dispatchEvent(new CustomEvent("pos-auth-expired", { detail: { path } }));
    }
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
  createCounterSale: (payload, receiptFile) => {
    const formData = new FormData();
    formData.append(
      "payload",
      new Blob([JSON.stringify(payload)], { type: "application/json" })
    );
    if (receiptFile) formData.append("receipt", receiptFile);
    return request("/orders/counter-sale", {
      method: "POST",
      body: formData,
    });
  },
  createOrder: (payload) =>
    request("/orders", { method: "POST", body: JSON.stringify(payload) }),
  payCash: (id, amountPaid, staff1) =>
    request(`/orders/${id}/pay-cash`, {
      method: "POST",
      body: JSON.stringify({ amountPaid, staff1 }),
    }),
  payOnline: (id, receiptFile, amountPaid, staff1) => {
    const formData = new FormData();
    formData.append("receipt", receiptFile);
    if (amountPaid !== undefined && amountPaid !== null && amountPaid !== "") {
      formData.append("amountPaid", String(amountPaid));
    }
    if (staff1) formData.append("staff1", staff1);
    return request(`/orders/${id}/pay-online`, {
      method: "POST",
      body: formData,
    });
  },
  notifyOrder: (id, staff2) =>
    request(`/orders/${id}/notify?staff2=${encodeURIComponent(staff2 || "")}`, {
      method: "POST",
    }),
  completeOrder: (id, staff2) =>
    request(`/orders/${id}/complete?staff2=${encodeURIComponent(staff2 || "")}`, {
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
  getStaffUsers: () => request("/staff-users"),
  createStaffUser: (payload) =>
    request("/staff-users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateStaffUser: (id, payload) =>
    request(`/staff-users/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteStaffUser: (id) =>
    request(`/staff-users/${id}`, {
      method: "DELETE",
    }),
  toggleStaffUserActive: (id, active) =>
    request(`/staff-users/${id}/active`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    }),
  loginStaffUser: (payload) =>
    request("/staff-users/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  validateStaffSession: () => request("/staff-users/staff-session"),
  logoutStaffSession: () =>
    request("/staff-users/staff-logout", { method: "POST" }),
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

