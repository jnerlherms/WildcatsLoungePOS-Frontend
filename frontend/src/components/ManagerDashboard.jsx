import { useCallback, useEffect, useRef, useState } from "react";
import { posApi } from "../api/posApi";
import { SalesSummaryPanel } from "./CashierDashboard";
import CategoryManager from "./CategoryManager";
import ProductManager from "./ProductManager";
import StaffSchedule from "./StaffSchedule";
import StaffSummary from "./StaffSummary";
import AttendanceHistory from "./AttendanceHistory";
import AttendanceOverride from "./AttendanceOverride";
import OrderHistory from "./OrderHistory";
import VoidTickets from "./VoidTickets";

export default function ManagerDashboard({ products, categories, onRefresh }) {
  const [tab, setTab] = useState("summary");
  const [pendingVoidCount, setPendingVoidCount] = useState(0);
  const [managerName, setManagerName] = useState(
    () => localStorage.getItem("pos_manager_name") || ""
  );
  const [managerPin, setManagerPin] = useState("");
  const [manager, setManager] = useState(
    () => JSON.parse(localStorage.getItem("pos_manager_session") || "null")
  );
  const initialManagerRef = useRef(manager);
  const [authError, setAuthError] = useState("");
  const [pinError, setPinError] = useState(false);
  const [pinShake, setPinShake] = useState(0);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const triggerPinError = (msg = "") => { setAuthError(msg); setPinError(true); setPinShake((n) => n + 1); };

  const refreshPendingVoidCount = useCallback(async () => {
    try {
      const tickets = await posApi.getVoidTickets("PENDING");
      setPendingVoidCount((tickets || []).length);
    } catch {
      setPendingVoidCount(0);
    }
  }, []);

  useEffect(() => {
    refreshPendingVoidCount();
  }, [refreshPendingVoidCount, onRefresh]);

  useEffect(() => {
    if (manager) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") window.history.back();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [manager]);

  const handleManagerLogin = async (e) => {
    e.preventDefault();
    setAuthError("");
    setPinError(false);
    if (!/^\d{4,8}$/.test(managerPin)) { triggerPinError(""); return; }
    try {
      const user = await posApi.loginManagerStaffUser({
        name: managerName.trim(),
        pin: managerPin,
      });
      localStorage.setItem("pos_manager_name", user.name);
      localStorage.setItem("pos_manager_session", JSON.stringify(user));
      setManager(user);
      setManagerPin("");
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleManagerLogout = useCallback(async (message = "", redirect = true) => {
    const notice = typeof message === "string" ? message : "";
    try {
      await posApi.logoutManagerSession();
    } catch {
      setAuthError("");
    }
    localStorage.removeItem("pos_manager_session");
    localStorage.removeItem("pos_manager_name");
    setManager(null);
    setManagerPin("");
    setAuthError(notice);
    setPinError(false);
    if (redirect && window.location.pathname !== "/time") {
      window.history.pushState({}, "", "/time");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }, []);

  useEffect(() => {
    const current = initialManagerRef.current;
    if (!current) return;
    if (!current.token) {
      handleManagerLogout("Manager session expired. Please log in again.", false);
      return;
    }
    let cancelled = false;
    posApi.validateManagerSession()
      .then((session) => {
        if (cancelled || !session) return;
        const next = { ...current, ...session };
        localStorage.setItem("pos_manager_session", JSON.stringify(next));
        setManager(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [handleManagerLogout]);

  useEffect(() => {
    const onExpired = (event) => {
      const path = event?.detail?.path || "";
      // Only treat manager-session endpoint failures as a manager logout.
      if (path.includes("/staff-users/session") || path.includes("/staff-users/logout")) {
        localStorage.removeItem("pos_manager_session");
        setManager(null);
        setAuthError("Manager session expired. Please log in again.");
      }
    };
    window.addEventListener("pos-auth-expired", onExpired);
    return () => window.removeEventListener("pos-auth-expired", onExpired);
  }, []);

  useEffect(() => {
    if (!manager?.expiresAt) return;
    const expiresAt = new Date(manager.expiresAt).getTime();
    if (!Number.isFinite(expiresAt)) return;
    const delay = Math.max(0, expiresAt - Date.now());
    const timer = setTimeout(
      () => handleManagerLogout("Manager session expired. Please log in again.", false),
      delay
    );
    return () => clearTimeout(timer);
  }, [manager, handleManagerLogout]);

  useEffect(() => {
    if (!manager) return;
    const IDLE_MS = 5 * 60 * 1000;
    const timeoutMinutes = Number(manager.timeoutMinutes) || 10;
    const PING_MS = Math.min(60 * 1000, Math.max(5 * 1000, (timeoutMinutes * 60 * 1000) / 12));
    let timeout;
    let lastPing = Date.now();
    const reset = () => {
      clearTimeout(timeout);
      const now = Date.now();
      if (now - lastPing >= PING_MS) {
        lastPing = now;
        posApi.validateManagerSession()
          .then((session) => {
            if (!session) return;
            const next = { ...manager, ...session };
            localStorage.setItem("pos_manager_session", JSON.stringify(next));
            setManager(next);
          })
          .catch(() => {});
      }
      timeout = setTimeout(
        () => handleManagerLogout("Manager session expired due to inactivity.", false),
        IDLE_MS
      );
    };
    const events = ["mousedown", "keydown", "mousemove", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => { clearTimeout(timeout); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [manager, handleManagerLogout]);

  return (
    <div className="manager-wrap">
      {manager && (
        <div className="section-heading">
          <div>
            <h2>Manager Dashboard</h2>
            <span className="muted">
              {`Logged in as ${manager.name}`}
            </span>
          </div>
          <div className="inline-actions">
            <button
              type="button"
              className="btn btn-danger btn-sm manager-logout-btn"
              onClick={() => setShowLogoutConfirm(true)}
            >
              Logout
            </button>
          </div>
        </div>
      )}

      {!manager ? (
        <section className="panel" style={{ maxWidth: 440, margin: "2rem auto", padding: "2rem" }}>
          <h2 style={{ marginBottom: "0.5rem" }}>Manager Login</h2>
          <p className="muted" style={{ marginBottom: "1.5rem" }}>
            Please enter your manager name and 4 to 8-digit PIN to access management tools.
          </p>
          {authError && <div className="alert error" style={{ marginBottom: "1rem" }}>{authError}</div>}
          <form className="stack-form" onSubmit={handleManagerLogin}>
            <label className="field">
              <span>Manager Name</span>
              <input
                className="input"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                placeholder="Manager name"
                required
              />
            </label>
            <label className="field">
              <span>Manager PIN</span>
              <input
                key={pinShake}
                type="text"
                autoComplete="off"
                data-lpignore="true"
                className={`input pin-masked${pinError ? " pin-input-error pin-shake" : ""}`}
                inputMode="numeric"
                maxLength={8}
                value={managerPin}
                onChange={(e) => { setManagerPin(e.target.value.replace(/\D/g, "").slice(0, 8)); if (pinError) { setPinError(false); setAuthError(""); } }}
                placeholder="4-8 digit PIN"
                required
              />
              <span className="field-note">Default PIN is 1234.</span>
            </label>
            <div style={{ display: "flex", gap: "1rem", marginTop: "1rem" }}>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={() => window.history.back()}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                Login
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
          {showLogoutConfirm && (
            <div className="modal-backdrop">
              <div className="modal modal-compact" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h3>Confirm Logout</h3>
                </div>
                <p className="muted">Are you sure you want to log out of the manager dashboard?</p>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setShowLogoutConfirm(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger manager-logout-btn"
                    onClick={() => {
                      setShowLogoutConfirm(false);
                      handleManagerLogout();
                    }}
                  >
                    Logout
                  </button>
                </div>
              </div>
            </div>
          )}

          {pendingVoidCount > 0 && (
            <div className="alert error void-pending-banner" role="alert">
              <span>
                There {pendingVoidCount === 1 ? "is" : "are"} {pendingVoidCount}{" "}
                pending void {pendingVoidCount === 1 ? "ticket" : "tickets"} awaiting
                review.
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setTab("void-tickets")}
              >
                Review Now
              </button>
            </div>
          )}

          <div className="subnav">
            <button
              type="button"
              className={`pill ${tab === "summary" ? "active" : ""}`}
              onClick={() => setTab("summary")}
            >
              Sales Summary
            </button>
            <button
              type="button"
              className={`pill ${tab === "staff-summary" ? "active" : ""}`}
              onClick={() => setTab("staff-summary")}
            >
              Staff Summary
            </button>
            <button
              type="button"
              className={`pill ${tab === "orders" ? "active" : ""}`}
              onClick={() => setTab("orders")}
            >
              All Orders
            </button>
            <button
              type="button"
              className={`pill ${tab === "attendance-history" ? "active" : ""}`}
              onClick={() => setTab("attendance-history")}
            >
              Time In / Out History
            </button>
            <button
              type="button"
              className={`pill ${tab === "schedule" ? "active" : ""}`}
              onClick={() => setTab("schedule")}
            >
              Staff Schedule
            </button>
            <button
              type="button"
              className={`pill ${tab === "products" ? "active" : ""}`}
              onClick={() => setTab("products")}
            >
              Products ({products.length})
            </button>
            <button
              type="button"
              className={`pill ${tab === "categories" ? "active" : ""}`}
              onClick={() => setTab("categories")}
            >
              Categories ({categories.length})
            </button>
            <button
              type="button"
              className={`pill ${tab === "void-tickets" ? "active" : ""}`}
              onClick={() => setTab("void-tickets")}
            >
              Void Tickets ({pendingVoidCount})
            </button>
            <button
              type="button"
              className={`pill ${tab === "override" ? "active" : ""}`}
              onClick={() => setTab("override")}
            >
              Override
            </button>
          </div>

          {tab === "summary" && <SalesSummaryPanel />}
          {tab === "staff-summary" && <StaffSummary />}
          {tab === "orders" && <OrderHistory todayOnly={false} />}
          {tab === "attendance-history" && <AttendanceHistory />}
          {tab === "schedule" && <StaffSchedule canEdit />}
          {tab === "products" && (
            <ProductManager
              products={products}
              categories={categories}
              onRefresh={onRefresh}
            />
          )}
          {tab === "categories" && (
            <CategoryManager categories={categories} onRefresh={onRefresh} />
          )}
          {tab === "void-tickets" && (
            <VoidTickets
              onRefresh={onRefresh}
              onTicketsChange={refreshPendingVoidCount}
            />
          )}
          {tab === "override" && <AttendanceOverride />}
        </>
      )}
    </div>
  );
}
