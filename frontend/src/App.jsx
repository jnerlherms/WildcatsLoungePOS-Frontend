import { useCallback, useEffect, useRef, useState } from "react";
import { BACKEND_BASE, posApi } from "./api/posApi";
import { subscribeToServerEvents } from "./api/serverEvents";
import AdminDashboard from "./components/AdminDashboard";
import AttendancePanel from "./components/AttendancePanel";
import OrderQueue from "./components/OrderQueue";
import CashierDashboard from "./components/CashierDashboard";
import CustomerMenu from "./components/CustomerMenu";
import ManagerDashboard from "./components/ManagerDashboard";
import MenuQrPanel from "./components/MenuQrPanel";
import StaffSchedule from "./components/StaffSchedule";
import SettingsPanel from "./components/SettingsPanel";
import {
  DEFAULT_STAFF_PREFERENCES,
  cacheStaffPreferences,
  normalizeStaffPreferences,
  readCachedStaffPreferences,
} from "./utils/staffPreferences";
import Toast, { ToastContainer } from "./components/Toast";

const OPERATION_VIEWS = [
  { id: "cashier", path: "/cashier", label: "Cashier Dashboard" },
  { id: "barista", path: "/barista", label: "Order Queue" },
  { id: "attendance", path: "/time", label: "Time In / Out" },
];

const WALK_IN_VIEWS = [
  { id: "walk-in", path: "/walk-in", label: "Walk-in Order" },
];

const MANAGEMENT_VIEWS = [
  { id: "schedule", path: "/schedule", label: "Staff Schedule" },
  { id: "manager", path: "/manager", label: "Manager" },
  { id: "admin", path: "/admin", label: "Admin" },
];

function resolveViewFromPath(pathname) {
  const path = pathname.toLowerCase();
  if (path.startsWith("/menu")) return "menu";
  if (path.startsWith("/walk-in")) return "walk-in";
  if (path.startsWith("/barista")) return "barista";
  if (path.startsWith("/time")) return "attendance";
  if (path.startsWith("/schedule")) return "schedule";
  if (path.startsWith("/manager")) return "manager";
  if (path.startsWith("/admin")) return "admin";
  if (path.startsWith("/settings")) return "settings";
  return "cashier";
}

function resolvePathFromView(view, cashierSubTab) {
  if (view === "cashier") {
    return cashierSubTab === "qr" ? "/cashier?tab=qr" : "/cashier";
  }
  if (view === "admin") {
    return "/admin";
  }
  if (view === "settings") {
    return "/settings";
  }
  return [...OPERATION_VIEWS, ...WALK_IN_VIEWS, ...MANAGEMENT_VIEWS]
    .find((item) => item.id === view)?.path || "/cashier";
}

function resolveCashierSubTab() {
  const tab = new URLSearchParams(window.location.search).get("tab");
  if (tab === "qr") return "qr";
  if (tab === "walk-in" || window.location.pathname.startsWith("/counter")) {
    return "walk-in";
  }
  return "counter";
}

const STAFF_SESSION_KEY = "pos_staff_session";
const LOGIN_PATH = "/login";
const CAFE_OPENING_HOUR = 8;
const CAFE_CLOSING_HOUR = 19;

function hasManagerRole(session) {
  return String(session?.role || "")
    .split(",")
    .map((role) => role.trim().toUpperCase())
    .includes("MANAGER");
}

function hasAdminRole(session) {
  return String(session?.role || "")
    .split(",")
    .map((role) => role.trim().toUpperCase())
    .includes("ADMIN");
}

function hasManagerAccess(session) {
  return hasManagerRole(session) || hasAdminRole(session);
}

function getManagementViews(session) {
  return MANAGEMENT_VIEWS.filter((view) => {
    if (view.id === "manager") return hasManagerAccess(session);
    if (view.id === "admin") return hasAdminRole(session);
    return true;
  });
}

function getDefaultViewForRole(session) {
  if (hasAdminRole(session)) return "admin";
  if (hasManagerRole(session)) return "manager";
  return "attendance";
}

function isOutsideCafeHours(date = new Date()) {
  const hour = date.getHours();
  return hour < CAFE_OPENING_HOUR || hour >= CAFE_CLOSING_HOUR;
}

function staffAccessBlocked(session) {
  return (
    Boolean(session) &&
    isOutsideCafeHours() &&
    !hasManagerRole(session) &&
    !hasAdminRole(session)
  );
}

export default function App() {
  const [activeView, setActiveView] = useState(() =>
    resolveViewFromPath(window.location.pathname)
  );
  const [cashierSubTab, setCashierSubTab] = useState(resolveCashierSubTab);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      return localStorage.getItem("pos_sidebar_open") !== "0";
    } catch {
      return true;
    }
  });
  const [sidebarTooltipVisible, setSidebarTooltipVisible] = useState(false);
  const sidebarTooltipTimerRef = useRef(null);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [orderDashboard, setOrderDashboard] = useState(null);
  const [pendingVoidCount, setPendingVoidCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState("");
  const [networkToast, setNetworkToast] = useState(null);
  const networkToastId = useRef(0);
  const lastNetworkToastRef = useRef({ message: "", at: 0 });
  const [seeding, setSeeding] = useState(false);
  const [staffSession, setStaffSession] = useState(() => {
    try {
      const session = JSON.parse(localStorage.getItem(STAFF_SESSION_KEY) || "null");
      if (staffAccessBlocked(session)) {
        localStorage.removeItem(STAFF_SESSION_KEY);
        return null;
      }
      return session;
    } catch {
      return null;
    }
  });
  const [loginName, setLoginName] = useState("");
  const [loginPin, setLoginPin] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [staffPreferences, setStaffPreferences] = useState(
    DEFAULT_STAFF_PREFERENCES
  );

  // Menu session state for /menu. The QR itself is a static link; the server
  // opens or refreshes a short-lived menu session for the browser.
  const [qrStatus, setQrStatus] = useState("checking"); // "checking" | "valid" | "invalid"

  useEffect(() => {
    const onPopState = () => {
      setActiveView(resolveViewFromPath(window.location.pathname));
      setCashierSubTab(resolveCashierSubTab());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const showNetworkToast = useCallback((message, success = false) => {
    if (!message) return;
    const now = Date.now();
    if (
      !success &&
      lastNetworkToastRef.current.message === message &&
      now - lastNetworkToastRef.current.at < 4000
    ) {
      return;
    }
    if (!success) {
      lastNetworkToastRef.current = { message, at: now };
    }
    networkToastId.current += 1;
    setNetworkToast({ key: networkToastId.current, message, success });
  }, []);

  useEffect(() => {
    const offlineMessage =
      "Network Connection Failed. Please check your connection.";
    const onOffline = () => showNetworkToast(offlineMessage);
    const onOnline = () => {
      lastNetworkToastRef.current = { message: "", at: 0 };
      showNetworkToast("Connection restored.", true);
    };
    const onNetworkError = (event) => {
      showNetworkToast(event?.detail?.message || offlineMessage);
    };

    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    window.addEventListener("pos-network-error", onNetworkError);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      onOffline();
    }
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pos-network-error", onNetworkError);
    };
  }, [showNetworkToast]);

  useEffect(() => {
    const staffId = staffSession?.id;
    if (staffId == null) {
      setStaffPreferences({ ...DEFAULT_STAFF_PREFERENCES });
      return undefined;
    }
    // Render the cached preferences immediately, then refresh from the account.
    setStaffPreferences(readCachedStaffPreferences(staffId));
    let cancelled = false;
    (async () => {
      try {
        const data = await posApi.getStaffPreferences();
        if (cancelled) return;
        const normalized = normalizeStaffPreferences(data);
        setStaffPreferences(normalized);
        cacheStaffPreferences(staffId, normalized);
      } catch {
        // Offline or unavailable: keep the cached/default preferences.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [staffSession?.id]);

  const saveStaffPreferences = useCallback(
    async (preferences) => {
      const normalized = normalizeStaffPreferences(preferences);
      const saved = normalizeStaffPreferences(
        await posApi.updateStaffPreferences(normalized)
      );
      setStaffPreferences(saved);
      cacheStaffPreferences(staffSession?.id, saved);
      return saved;
    },
    [staffSession?.id]
  );

  useEffect(() => {
    if (activeView === "menu") return;
    if (!staffSession) {
      if (window.location.pathname !== LOGIN_PATH) {
        window.history.replaceState({}, "", LOGIN_PATH);
      }
      return;
    }
    if (
      window.location.pathname === LOGIN_PATH ||
      window.location.pathname === "/"
    ) {
      const nextView = getDefaultViewForRole(staffSession);
      if (nextView !== activeView) {
        setActiveView(nextView);
      }
      window.history.replaceState({}, "", resolvePathFromView(nextView, cashierSubTab));
    }
  }, [activeView, cashierSubTab, staffSession]);

  useEffect(() => {
    if (
      activeView === "menu" ||
      !staffSession ||
      hasManagerRole(staffSession) ||
      hasAdminRole(staffSession)
    ) {
      return;
    }
    const checkCafeHours = () => {
      if (!isOutsideCafeHours()) return;
      localStorage.removeItem(STAFF_SESSION_KEY);
      setStaffSession(null);
      setLoginPin("");
      setLoginError("Cafe is open from 8:00 AM to 7:00 PM.");
    };
    checkCafeHours();
    const timer = setInterval(checkCafeHours, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkCafeHours();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeView, staffSession]);

  const navigateStaffView = (view) => {
    setActiveView(view.id);
    if (view.id === "cashier") setCashierSubTab("counter");
    if (view.id === "walk-in") setCashierSubTab("walk-in");
    closeSidebarOnMobile();
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== view.path) {
      window.history.pushState({}, "", view.path);
    }
  };

  const clearSidebarTooltipTimer = () => {
    if (sidebarTooltipTimerRef.current) {
      clearTimeout(sidebarTooltipTimerRef.current);
      sidebarTooltipTimerRef.current = null;
    }
  };

  const hideSidebarTooltip = () => {
    clearSidebarTooltipTimer();
    setSidebarTooltipVisible(false);
  };

  const handleSidebarTogglePointerDown = (event) => {
    if (event.pointerType !== "touch") return;
    clearSidebarTooltipTimer();
    sidebarTooltipTimerRef.current = setTimeout(() => {
      setSidebarTooltipVisible(true);
    }, 1000);
  };

  const handleSidebarTogglePointerEnd = () => {
    hideSidebarTooltip();
  };

  useEffect(() => () => clearSidebarTooltipTimer(), []);

  const closeSidebarOnMobile = () => {
    if (window.innerWidth > 900) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest(".sidebar")) {
      active.blur();
    }
    setSidebarOpen(false);
    try { localStorage.setItem("pos_sidebar_open", "0"); } catch {}
  };

  const toggleSidebar = () => {
    const isMobile = window.innerWidth <= 900;
    const opening = !sidebarOpen;
    hideSidebarTooltip();
    if (!opening) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest(".sidebar")) {
        active.blur();
      }
    }
    setSidebarOpen((v) => {
      const next = !v;
      try { localStorage.setItem('pos_sidebar_open', next ? '1' : '0'); } catch {}
      return next;
    });
    if (isMobile && opening) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  };

  const openMenuQr = () => {
    setActiveView("cashier");
    setCashierSubTab("qr");
    closeSidebarOnMobile();
    const target = "/cashier?tab=qr";
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== target) {
      window.history.pushState({}, "", target);
    }
  };

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setConnectionError("");
    try {
      const queueStatuses = ["PENDING_PAYMENT", "PAID", "READY"];
      const [catData, prodData, queueSets, dashboardData, voidTicketData] = await Promise.all([
        posApi.getCategories(),
        posApi.getProducts(),
        Promise.all(queueStatuses.map((status) => posApi.getOrders(status))),
        posApi.getOrderDashboard().catch(() => null),
        posApi.getVoidTickets("PENDING").catch(() => []),
      ]);
      const queueOrders = queueSets.flat();
      const seen = new Set();
      const mergedOrders = queueOrders.filter((order) => {
        if (seen.has(order.id)) return false;
        seen.add(order.id);
        return true;
      });
      setCategories(catData);
      setProducts(prodData);
      setOrders(mergedOrders);
      setOrderDashboard(dashboardData);
      setPendingVoidCount((voidTicketData || []).length);
    } catch (err) {
      console.error(`Cannot reach API at ${BACKEND_BASE}`, err);
      setConnectionError(
        "Unable to connect to the server. Please check your connection and try again."
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeView !== "menu" && !staffSession) return;
    loadAll();
  }, [loadAll, activeView, staffSession]);

  const ordersRequestRef = useRef(false);
  const refreshOrders = useCallback(async () => {
    if (ordersRequestRef.current) return;
    ordersRequestRef.current = true;
    try {
      const [queueSets, dashboardData] = await Promise.all([
        Promise.all(["PENDING_PAYMENT", "PAID", "READY"].map((status) => posApi.getOrders(status))),
        posApi.getOrderDashboard().catch(() => null),
      ]);
      const seen = new Set();
      setOrders(queueSets.flat().filter((order) => {
        if (seen.has(order.id)) return false;
        seen.add(order.id);
        return true;
      }));
      setOrderDashboard(dashboardData);
    } catch (err) {
      console.error(`Cannot reach API at ${BACKEND_BASE}`, err);
      setConnectionError(
        "Unable to connect to the server. Please check your connection and try again."
      );
    } finally {
      ordersRequestRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!staffSession) return;
    const unsubscribeOrders = subscribeToServerEvents(
      "/api/stream/staff",
      "orders-updated",
      () => refreshOrders()
    );
    const unsubscribeAttendance = subscribeToServerEvents(
      "/api/stream/staff",
      "attendance-updated",
      () => loadAll(true)
    );

    return () => {
      unsubscribeOrders();
      unsubscribeAttendance();
    };
  }, [staffSession, refreshOrders, loadAll]);

  useEffect(() => {
    if (activeView !== "menu") return;
    let cancelled = false;

    setQrStatus("checking");
    posApi
      .openMenuSession()
      .then((res) => {
        if (cancelled) return;
        if (!res?.sessionId) {
          setQrStatus("invalid");
          return;
        }
        // Drop the legacy ?qr= token from old links; it is no longer needed.
        if (new URLSearchParams(window.location.search).has("qr")) {
          window.history.replaceState({}, "", "/menu");
        }
        setQrStatus("valid");
      })
      .catch(() => {
        if (!cancelled) {
          setQrStatus("invalid");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeView]);

  const handleSeedSampleData = async () => {
    setSeeding(true);
    setConnectionError("");
    try {
      const catCoffee = await posApi.createCategory({
        name: "Coffee",
        categoryType: "DRINK",
        description: "Espresso and brewed drinks",
      });
      const catTea = await posApi.createCategory({
        name: "Tea & Matcha",
        categoryType: "DRINK",
        description: "Non-coffee signature drinks",
      });
      const catPastry = await posApi.createCategory({
        name: "Pastries",
        categoryType: "PASTRY",
        description: "Fresh baked snacks",
      });

      await Promise.all([
        posApi.createProduct({
          sku: "COF-001",
          name: "Iced Americano",
          price: 95.0,
          stock: 30,
          categoryId: catCoffee.id,
          active: true,
          customizable: true,
          mediumAddon: 15.0,
          largeAddon: 30.0,
        }),
        posApi.createProduct({
          sku: "COF-002",
          name: "Spanish Latte",
          price: 135.0,
          stock: 25,
          categoryId: catCoffee.id,
          active: true,
          customizable: true,
          mediumAddon: 15.0,
          largeAddon: 30.0,
        }),
        posApi.createProduct({
          sku: "TE×001",
          name: "Iced Matcha Latte",
          price: 145.0,
          stock: 20,
          categoryId: catTea.id,
          active: true,
          customizable: true,
          mediumAddon: 15.0,
          largeAddon: 30.0,
        }),
        posApi.createProduct({
          sku: "PAS-001",
          name: "Butter Croissant",
          price: 80.0,
          stock: 18,
          categoryId: catPastry.id,
          active: true,
          customizable: false,
        }),
      ]);
      await loadAll();
    } catch (err) {
      setConnectionError(err.message);
    } finally {
      setSeeding(false);
    }
  };

  const isCustomerMenu = activeView === "menu";
  const pendingCount = orderDashboard?.awaitingPayment ?? orders.filter((o) => o.status === "PENDING_PAYMENT").length;
  const paidCount = orderDashboard?.inBaristaQueue ?? orders.filter((o) => o.status === "PAID" || o.status === "READY").length;

  const renderNavButtons = (views) =>
    views.map((view) => {
      const count =
        view.id === "cashier"
          ? pendingCount
          : view.id === "barista"
            ? paidCount
            : 0;
      const isActive =
        activeView === view.id &&
        !(view.id === "cashier" && cashierSubTab === "qr");
      const shortLabel = {
        "cashier": "Cash",
        "barista": "Queue",
        "attendance": "Time",
        "walk-in": "Walk",
        "schedule": "Sched",
        "manager": "Mgr",
        "admin": "Admin",
      }[view.id] || view.label.slice(0, 4);
      return (
        <button
          key={view.id}
          type="button"
          className={`nav-tab ${isActive ? "active" : ""}`}
          data-short={shortLabel}
          title={view.label}
          onClick={() => navigateStaffView(view)}
        >
          <span className="nav-label">{view.label}</span>
          {view.id === "manager" ? (
            pendingVoidCount > 0 && (
              <span className="tab-count manager-count">{pendingVoidCount}</span>
            )
          ) : (
            count > 0 && <span className="tab-count">{count}</span>
          )}
        </button>
      );
    });

  const handleCashierSubTabChange = (tab) => {
    setCashierSubTab(tab);
    if (tab === "walk-in") {
      setActiveView("walk-in");
      window.history.pushState({}, "", "/walk-in");
    } else if (activeView === "walk-in") {
      setActiveView("cashier");
      window.history.pushState({}, "", "/cashier");
    }
  };

  const handleStaffLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    if (!loginName.trim()) {
      setLoginError("Staff name is required.");
      return;
    }
    if (!/^\d{4,8}$/.test(loginPin)) {
      setLoginError("PIN must be 4 to 8 digits.");
      return;
    }
    setLoginBusy(true);
    try {
      const user = await posApi.loginStaffUser({
        name: loginName.trim(),
        pin: loginPin,
      });
      localStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(user));
      setStaffSession(user);
      setLoginPin("");
      setLoginError("");
      const nextView = getDefaultViewForRole(user);
      setActiveView(nextView);
      window.history.replaceState(
        {},
        "",
        resolvePathFromView(nextView, cashierSubTab)
      );
    } catch (err) {
      setLoginError(err.message || "Invalid staff name or PIN.");
    } finally {
      setLoginBusy(false);
    }
  };

  useEffect(() => {
    if (activeView === "menu" || !staffSession?.token) return;
    const onExpired = () => {
      localStorage.removeItem(STAFF_SESSION_KEY);
      setStaffSession(null);
      setLoginPin("");
      setLoginError("This account was logged in on another device. Please log in again.");
    };
    window.addEventListener("pos-auth-expired", onExpired);
    return () => window.removeEventListener("pos-auth-expired", onExpired);
  }, [activeView, staffSession]);

  useEffect(() => {
    if (activeView === "menu") return;
    if (staffSession && !staffSession.token) {
      localStorage.removeItem(STAFF_SESSION_KEY);
      setStaffSession(null);
      setLoginPin("");
      setLoginError("Please log in again to continue.");
      return;
    }
    if (!staffSession?.token) return;
    // Navigating while offline must not attempt session validation; a failed
    // transport call is not proof that the session was invalidated.
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    let cancelled = false;
    (async () => {
      try {
        const valid = await posApi.validateStaffSession();
        if (!cancelled && valid) {
          localStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(valid));
          setStaffSession((prev) => ({ ...(prev || {}), ...valid }));
        }
      } catch (err) {
        if (cancelled) return;
        // A dropped connection must not log the user out. Only an explicit
        // 401 means the session was invalidated or has expired.
        if (err?.status !== 401) return;
        localStorage.removeItem(STAFF_SESSION_KEY);
        setStaffSession(null);
        setLoginPin("");
        setLoginError(err.message || "Session expired. Please log in again.");
      }
    })();
    return () => { cancelled = true; };
  }, [activeView, staffSession?.token]);

  const handleStaffLogout = async () => {
    setLogoutBusy(true);
    try {
      await posApi.logoutStaffSession();
    } catch {
      // ignore
    }
    localStorage.removeItem(STAFF_SESSION_KEY);
    setStaffSession(null);
    setLoginPin("");
    setLoginError("");
    setShowLogoutConfirm(false);
    setLogoutBusy(false);
  };

  if (!isCustomerMenu && !staffSession) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true" />
            <div>
              <h1>Wildcats Lounge POS</h1>
              <span className="subtitle">Staff Login Required</span>
            </div>
          </div>
        </header>
        {networkToast && (
          <ToastContainer>
            <Toast
              key={networkToast.key}
              message={networkToast.message}
              success={networkToast.success}
              onClose={() => setNetworkToast(null)}
            />
          </ToastContainer>
        )}
        <div className="status-tracker-wrap">
          <section className="panel qr-lock-card">
            <span className="badge info">STAFF ACCESS</span>
            <h2>Login to POS</h2>
            <p className="muted">Use your staff name and 4 to 8-digit PIN.</p>
            <form className="stack-form" onSubmit={handleStaffLogin} style={{ width: "100%", maxWidth: 320, marginTop: 16 }}>
              <label className="field">
                <span>Staff Name</span>
                <input
                  type="text"
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  autoComplete="username"
                  placeholder="Enter staff name"
                />
              </label>
              <label className={`field ${loginError ? "shake" : ""}`}>
                <span>PIN</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  data-lpignore="true"
                  className="pin-masked"
                  value={loginPin}
                  onChange={(e) => setLoginPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  maxLength={8}
                  placeholder="4-8 digit PIN"
                />
              </label>
              {loginError && <div className="alert error">{loginError}</div>}
              <button type="submit" className="btn btn-primary" disabled={loginBusy}>
                {loginBusy ? "Logging in..." : "Login"}
              </button>
            </form>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {isCustomerMenu && (
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true"></div>
            <div>
              <h1>Wildcats Lounge Menu</h1>
              <span className="subtitle">Freshly brewed - Pay at the counter</span>
            </div>
          </div>
        </header>
      )}

      {networkToast && (
        <ToastContainer>
          <Toast
            key={networkToast.key}
            message={networkToast.message}
            success={networkToast.success}
            onClose={() => setNetworkToast(null)}
          />
        </ToastContainer>
      )}

      <div className={`app-body${!isCustomerMenu ? " staff-layout" : ""}${!isCustomerMenu && !sidebarOpen ? " sidebar-hidden" : ""}`}>
        {!isCustomerMenu && (
          <aside
            className={`sidebar${sidebarOpen ? "" : " is-hidden"}`}
            aria-hidden={!sidebarOpen && window.innerWidth > 900 ? true : undefined}
            inert={!sidebarOpen && window.innerWidth > 900 ? "" : undefined}
          >
            <div className="sidebar-inner">
            <div className="sidebar-header">
              <div className="brand">
                <button
                  type="button"
                  className={`brand-mark sidebar-menu-toggle${sidebarTooltipVisible ? " show-tooltip" : ""}`}
                  onClick={toggleSidebar}
                  onPointerDown={handleSidebarTogglePointerDown}
                  onPointerUp={handleSidebarTogglePointerEnd}
                  onPointerLeave={handleSidebarTogglePointerEnd}
                  onPointerCancel={handleSidebarTogglePointerEnd}
                  onBlur={hideSidebarTooltip}
                  aria-label={sidebarOpen ? "Collapse Navigation Menu" : "Open Navigation Menu"}
                  data-tooltip={sidebarOpen ? "Collapse Navigation Menu" : "Open Navigation Menu"}
                >
                  <span
                    className="material-symbols-outlined menu-arrow menu-arrow-desktop"
                    aria-hidden="true"
                  >
                    {sidebarOpen ? "chevron_left" : "chevron_right"}
                  </span>
                  <span
                    className="material-symbols-outlined menu-arrow menu-arrow-mobile"
                    aria-hidden="true"
                  >
                    {sidebarOpen ? "expand_less" : "expand_more"}
                  </span>
                </button>
                <div>
                  <h1>Wildcats Lounge POS</h1>
                  <span className="subtitle">Order - Pay - Queue</span>
                </div>
              </div>
            </div>
            <div className="side-nav-label">Orders</div>
            <nav className="side-nav side-nav-qr" aria-label="Orders">
              <button
                type="button"
                className={`nav-tab ${
                  activeView === "cashier" && cashierSubTab === "qr"
                    ? "active"
                    : ""
                }`}
                data-short="QR"
                title="Online QR Order"
                onClick={openMenuQr}
              >
                <span className="nav-label">Online QR Order</span>
              </button>
              {renderNavButtons(WALK_IN_VIEWS)}
            </nav>
            <div className="side-nav-label">Operations</div>
            <nav className="side-nav" aria-label="Operations">
              {renderNavButtons(OPERATION_VIEWS)}
            </nav>
            <div className="side-nav-label">Management</div>
            <nav className="side-nav" aria-label="Management">
              {renderNavButtons(getManagementViews(staffSession))}
            </nav>
            <div className="sidebar-footer">
              <span className="sidebar-staff-name">
                Logged in as <strong>{staffSession?.name}</strong>
              </span>
              <div style={{ display: "flex", gap: "0.4rem", width: "100%", marginTop: "0.25rem" }}>
                <button
                  type="button"
                  className={`btn btn-sm sidebar-settings-btn${activeView === "settings" ? " active" : ""}`}
                  style={{ flex: 1, textAlign: "center" }}
                  onClick={() => navigateStaffView({ id: "settings", path: "/settings", label: "Settings" })}
                >
                  Settings
                </button>
                <button
                  type="button"
                  className="btn btn-sm sidebar-logout-btn"
                  style={{ flex: 1, textAlign: "center" }}
                  onClick={() => setShowLogoutConfirm(true)}
                >
                  Logout
                </button>
              </div>
            </div>
            </div>
          </aside>
        )}

        {!isCustomerMenu && !sidebarOpen && (
          <button
            type="button"
            className={`brand-mark sidebar-menu-toggle sidebar-menu-float${sidebarTooltipVisible ? " show-tooltip" : ""}`}
            onClick={toggleSidebar}
            onPointerDown={handleSidebarTogglePointerDown}
            onPointerUp={handleSidebarTogglePointerEnd}
            onPointerLeave={handleSidebarTogglePointerEnd}
            onPointerCancel={handleSidebarTogglePointerEnd}
            onBlur={hideSidebarTooltip}
            aria-label="Open Navigation Menu"
            data-tooltip="Open Navigation Menu"
          >
            <span
              className="material-symbols-outlined menu-arrow menu-arrow-desktop"
              aria-hidden="true"
            >
              chevron_right
            </span>
            <span
              className="material-symbols-outlined menu-arrow menu-arrow-mobile"
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>
        )}

        <main className="main-content">
        {connectionError && (
          <div className="alert error">{connectionError}</div>
        )}
        {isCustomerMenu ? (
          qrStatus === "checking" ? (
            <div className="status-tracker-wrap">
              <section className="panel qr-lock-card">
                <h2>Verifying QR Code...</h2>
                <p className="muted">Please wait a moment.</p>
              </section>
            </div>
          ) : qrStatus === "invalid" ? (
            <div className="status-tracker-wrap">
              <section className="panel qr-lock-card">
                <div className="qr-lock-icon" aria-hidden="true">
                  
              </div>
                <span className="badge warning">MENU SESSION</span>
                <h2>Menu is Temporarily Unavailable</h2>
                <p className="muted">
                  We could not start a menu session. Please scan the cafe QR
                  code again. If the problem continues, ask a staff member for
                  help.
                </p>
              </section>
            </div>
          ) : loading ? (
            <div className="status-tracker-wrap">
              <section
                className="panel qr-lock-card menu-loading-card"
                role="status"
                aria-live="polite"
              >
                <span className="menu-loading-spinner" aria-hidden="true" />
                <h2>Loading Menu...</h2>
                <p className="muted">
                  Getting the latest products ready for you.
                </p>
              </section>
            </div>
          ) : (
            <CustomerMenu
              products={products}
              categories={categories}
              orders={orders}
              onOrderPlaced={() => loadAll(true)}
              onSeedSampleData={handleSeedSampleData}
              seeding={seeding}
            />
          )
        ) : activeView === "barista" ? (
          <OrderQueue orders={orders} onRefresh={loadAll} />
        ) : activeView === "attendance" ? (
          <AttendancePanel />
        ) : activeView === "schedule" ? (
          <StaffSchedule canEdit={false} />
        ) : activeView === "settings" ? (
          <SettingsPanel
            staffSession={staffSession}
            preferences={staffPreferences}
            onSavePreferences={saveStaffPreferences}
            onLogout={() => setShowLogoutConfirm(true)}
          />
        ) : activeView === "manager" ? (
          hasManagerAccess(staffSession) ? (
            <ManagerDashboard
              products={products}
              categories={categories}
              onRefresh={loadAll}
            />
          ) : (
            <div className="status-tracker-wrap">
              <section className="panel qr-lock-card">
                <span className="badge danger">MANAGER ACCESS ONLY</span>
                <h2>Manager Role Required</h2>
                <p className="muted">
                  You must log in at /login using an account with the Manager or
                  Admin role to access /manager.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigateStaffView(OPERATION_VIEWS[0])}
                >
                  Go to Cashier Dashboard
                </button>
              </section>
            </div>
          )
        ) : activeView === "admin" ? (
          hasAdminRole(staffSession) ? (
            <AdminDashboard onRefresh={loadAll} />
          ) : (
            <div className="status-tracker-wrap">
              <section className="panel qr-lock-card">
                <span className="badge danger">ADMIN ACCESS ONLY</span>
                <h2>Admin Role Required</h2>
                <p className="muted">
                  You must log in at /login using an account with the Admin role
                  to access /admin.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigateStaffView(OPERATION_VIEWS[0])}
                >
                  Go to Cashier Dashboard
                </button>
              </section>
            </div>
          )
        ) : activeView === "cashier" && cashierSubTab === "qr" ? (
          <MenuQrPanel />
        ) : (
          <CashierDashboard
            products={products}
            categories={categories}
            orders={orders}
            orderDashboard={orderDashboard}
            onRefresh={loadAll}
            loading={loading}
            preferences={staffPreferences}
            subTab={activeView === "walk-in" ? "walk-in" : cashierSubTab}
            onSubTabChange={handleCashierSubTabChange}
            onOpenAttendance={() =>
              navigateStaffView({
                id: "attendance",
                path: "/time",
                label: "Time In / Out",
              })
            }
          />
        )}
        </main>
      </div>

      {showLogoutConfirm && (
        <div className="modal-backdrop">
          <div className="modal modal-compact">
            <div className="modal-header">
              <h3>Confirm Logout</h3>
            </div>
            <p className="muted">
              Are you sure you want to log out of Wildcats Lounge POS?
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowLogoutConfirm(false)}
                disabled={logoutBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleStaffLogout}
                disabled={logoutBusy}
              >
                {logoutBusy ? "Logging out..." : "Logout"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


