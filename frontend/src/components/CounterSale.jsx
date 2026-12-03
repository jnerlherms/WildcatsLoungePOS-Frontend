import { useCallback, useEffect, useState } from "react";
import { posApi } from "../api/posApi";
import {
  formatStaffOnDuty,
  getCashierBaristaNames,
  getTodayIso,
  isLunchBreakAt,
  isRoleOvertime,
} from "../utils/staffStatus";

const formatMoney = (value) => `₱${Number(value || 0).toFixed(2)}`;

const requiresBarista = (product) => {
  const type = product.category?.categoryType;
  if (type) return String(type).toUpperCase() !== "PASTRY";
  const category = String(product.category?.name || "").toLowerCase();
  return (
    !category.includes("pastry") &&
    !category.includes("pastries") &&
    !category.includes("dessert")
  );
};

const getInitials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("") || "☕";

export default function CounterSale({ products, categories, onRefresh }) {
  const [cashierName, setCashierName] = useState("");
  const [staffOnDuty, setStaffOnDuty] = useState("");
  const [cashierOvertime, setCashierOvertime] = useState(false);
  const [lunchStaffName, setLunchStaffName] = useState("");
  const [lunchStaffNames, setLunchStaffNames] = useState([]);
  const [cart, setCart] = useState([]);
  const [cashAmount, setCashAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const syncCashier = async () => {
      try {
        const today = getTodayIso();
        const [active, shifts, attendance] = await Promise.all([
          posApi.getActiveShifts(),
          posApi.getShifts(today),
          posApi.getAttendance(today),
        ]);
        if (cancelled) return;
        const name = active?.CASHIER || active?.BARISTA || "";
        setCashierName(name);
        setStaffOnDuty(formatStaffOnDuty(active));
        setCashierOvertime(
          isRoleOvertime("CASHIER", name, shifts || [], attendance || [])
        );
      } catch {
        if (!cancelled) {
          setCashierName("");
          setStaffOnDuty("");
          setCashierOvertime(false);
        }
      }
    };
    syncCashier();
    const timer = setInterval(syncCashier, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    posApi
      .getAllShifts()
      .then((shifts) => {
        if (!cancelled) setLunchStaffNames(getCashierBaristaNames(shifts || []));
      })
      .catch(() => {
        if (!cancelled) setLunchStaffNames([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!onRefresh) return;
    const timer = setInterval(() => onRefresh(true), 8000);
    return () => clearInterval(timer);
  }, [onRefresh]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 10000);
    return () => clearTimeout(timer);
  }, [notice]);

  const visibleProducts = products.filter((product) => {
    const matchesSearch = String(product.name || "")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
    const matchesCategory =
      !selectedCategory || String(product.category?.id) === String(selectedCategory);
    return product.active && matchesSearch && matchesCategory;
  });

  const cartQuantity = useCallback(
    (productId) =>
      cart
        .filter((item) => String(item.product.id) === String(productId))
        .reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const addProduct = (product) => {
    if (product.stock <= 0) return;
    if (cartQuantity(product.id) >= product.stock) {
      setError(`Only ${product.stock} left in stock for ${product.name}.`);
      return;
    }
    setError("");
    setCart((prev) => {
      const existing = prev.find(
        (item) => String(item.product.id) === String(product.id)
      );
      if (existing) {
        return prev.map((item) =>
          item === existing ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const changeQuantity = (productId, delta) => {
    setError("");
    setCart((prev) =>
      prev
        .map((item) =>
          String(item.product.id) === String(productId)
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const total = cart.reduce(
    (sum, item) => sum + Number(item.product.price || 0) * item.quantity,
    0
  );
  const parsedCash = Number(cashAmount || 0);
  const change = Math.max(0, parsedCash - total);
  const hasPastry = cart.some((item) => !requiresBarista(item.product));
  const hasDrink = cart.some((item) => requiresBarista(item.product));
  const lunchBreak = isLunchBreakAt(new Date(now));
  const needsLunchStaffName = lunchBreak && !cashierName;
  const lunchStaffNameValid = lunchStaffNames.some(
    (name) => name.toLowerCase() === lunchStaffName.trim().toLowerCase()
  );
  const saleCashierName =
    cashierName ||
    (needsLunchStaffName && lunchStaffNameValid
      ? lunchStaffName.trim()
      : "");
  const canSell = Boolean(saleCashierName);

  const handleCompleteSale = async () => {
    if (!canSell) {
      setError("No cashier is timed in. Counter sales are disabled.");
      return;
    }
    if (cart.length === 0) {
      setError("Add at least one item to the sale.");
      return;
    }
    if (hasDrink && !customerName.trim()) {
      setError("Customer name is required for drinks.");
      return;
    }
    if (parsedCash < total) {
      setError(`Amount received must be at least ${formatMoney(total)}.`);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await posApi.createCounterSale({
        cashierName: saleCashierName,
        customerName: customerName.trim(),
        amountPaid: Number(parsedCash.toFixed(2)),
        items: cart.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
        })),
      });
      const savedOrders = Array.isArray(saved) ? saved : [saved];
      const pastryOrder = savedOrders.find((order) => order.status === "COMPLETED");
      const drinkOrder = savedOrders.find((order) => order.status === "PAID");
      const totalChange = savedOrders.reduce(
        (sum, order) => sum + Number(order.changeAmount || 0),
        0
      );
      const routes = [];
      if (pastryOrder) routes.push(`${pastryOrder.orderNumber} completed`);
      if (drinkOrder) {
        routes.push(
          drinkOrder.prepareAfter
            ? `${drinkOrder.orderNumber} held until 1:00 PM`
            : `${drinkOrder.orderNumber} sent to Barista Queue`
        );
      }
      setNotice(`${routes.join(" • ")}. Change: ${formatMoney(totalChange)}.`);
      setCart([]);
      setCashAmount("");
      setCustomerName("");
      await onRefresh(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dashboard-wrap">
      <div className="counter-toolbar">
        {needsLunchStaffName ? (
          <div className="lunch-staff-group">
            <label className="field staff-field">
              <span>Staff/s on Duty (Lunch Break)</span>
              <input
                className="input"
                list="counter-lunch-staff-names"
                placeholder="Cashier or Barista name"
                value={lunchStaffName}
                onChange={(e) => setLunchStaffName(e.target.value)}
              />
              <datalist id="counter-lunch-staff-names">
                {lunchStaffNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            {!canSell && (
              <div className="alert error">
                Enter a valid Cashier or Barista name to sell.
              </div>
            )}
            <div className="alert info">
              Enter the Cashier or Barista handling this sale. Drinks start
              preparing at 1:00 PM.
            </div>
          </div>
        ) : (
          <div className="field staff-field">
            <span>Staff/s on Duty</span>
            <div
              className={`input staff-status${
                staffOnDuty
                  ? cashierOvertime
                    ? " overtime"
                    : " active"
                  : " inactive"
              }`}
            >
              {staffOnDuty
                ? cashierOvertime
                  ? `${staffOnDuty} — Overtime`
                  : staffOnDuty
                : "No Staff Timed In"}
            </div>
          </div>
        )}
        {!needsLunchStaffName && !canSell && (
          <div className="alert error">A cashier must be timed in to sell.</div>
        )}
      </div>

      <div className="pos-layout">
        <section className="panel catalog-panel">
          <div className="toolbar">
            <input
              type="text"
              className="input search-input"
              placeholder="Search items..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="category-pills">
              <button
                type="button"
                className={`pill ${selectedCategory === "" ? "active" : ""}`}
                onClick={() => setSelectedCategory("")}
              >
                All
              </button>
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  className={`pill ${
                    String(selectedCategory) === String(category.id) ? "active" : ""
                  }`}
                  onClick={() => setSelectedCategory(String(category.id))}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>

          {visibleProducts.length === 0 ? (
            <div className="empty-state">
              <p>No items match your search.</p>
            </div>
          ) : (
            <div className="product-grid">
              {visibleProducts.map((product) => {
                const outOfStock = product.stock <= 0;
                const inSaleQty = cartQuantity(product.id);
                return (
                  <button
                    key={product.id}
                    type="button"
                    className={`product-card ${outOfStock ? "out-of-stock" : ""} ${
                      inSaleQty > 0 ? "in-cart" : ""
                    }`}
                    onClick={() => addProduct(product)}
                    disabled={outOfStock}
                  >
                    {inSaleQty > 0 && (
                      <span className="cart-qty-pill">{inSaleQty} in sale</span>
                    )}
                    <div className="product-meta">
                      <div className="product-thumb">{getInitials(product.name)}</div>
                      <span className="badge">
                        {product.category?.name || "Menu"}
                      </span>
                    </div>
                    <div>
                      <h3 className="product-name">{product.name}</h3>
                      <span className="sku">
                        {requiresBarista(product)
                          ? "Goes to Barista Queue"
                          : "Ready immediately"}
                      </span>
                    </div>
                    <div className="product-footer">
                      <span className="price">{formatMoney(product.price)}</span>
                      <span
                        className={`stock ${outOfStock ? "danger" : "available"}`}
                      >
                        {outOfStock
                          ? "Unavailable"
                          : product.category?.categoryType === "PASTRY"
                            ? `${product.stock} available`
                            : "Available"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="panel cart-panel">
          <div className="cart-header">
            <h2>Walk-in Order</h2>
            {cart.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setCart([])}
              >
                Clear
              </button>
            )}
          </div>

          {error && <div className="alert error">{error}</div>}
          {notice && (
            <div className="counter-sale-notice" role="status" key={notice}>
              <div className="notice-content">
                <span>{notice}</span>
                <button
                  type="button"
                  className="notice-close"
                  onClick={() => setNotice("")}
                  aria-label="Dismiss notification"
                >
                  ×
                </button>
              </div>
              <div className="notice-life">
                <span />
              </div>
            </div>
          )}

          <div className="cart-items">
            {cart.length === 0 ? (
              <p className="muted center">Tap items to add them here.</p>
            ) : (
              cart.map((item) => (
                <div key={item.product.id} className="cart-row">
                  <div className="cart-row-info">
                    <strong>{item.product.name}</strong>
                    <span className="muted">
                      {formatMoney(item.product.price)} × {item.quantity}
                    </span>
                  </div>
                  <div className="cart-row-actions">
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => changeQuantity(item.product.id, -1)}
                    >
                      −
                    </button>
                    <span className="qty-value">{item.quantity}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => changeQuantity(item.product.id, 1)}
                    >
                      +
                    </button>
                    <span className="line-total">
                      {formatMoney(item.product.price * item.quantity)}
                    </span>
                    <button
                      type="button"
                      className="remove-btn"
                      onClick={() => changeQuantity(item.product.id, -item.quantity)}
                      title="Remove item"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="checkout-box">
            {cart.length > 0 && (
              <div className="counter-sale-route-summary">
                {hasPastry && (
                  <span className="counter-sale-route ready">Ready Now</span>
                )}
                {hasDrink && (
                  <span className="counter-sale-route barista">Barista Queue</span>
                )}
              </div>
            )}

            <div className="summary-row total">
              <span>Total</span>
              <span>{formatMoney(total)}</span>
            </div>

            {hasDrink && (
              <label className="field">
                <span>Customer Name (for Barista callout)</span>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Maria"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  required
                />
              </label>
            )}

            <label className="field">
              <span>Amount Received</span>
              <input
                type="number"
                min="0"
                step="0.01"
                className="input"
                placeholder={total.toFixed(2)}
                value={cashAmount}
                onChange={(event) => setCashAmount(event.target.value)}
              />
            </label>

            <div className="quick-cash-row">
              <button
                type="button"
                className="pill"
                onClick={() => setCashAmount(total.toFixed(2))}
              >
                Exact
              </button>
              {[100, 200, 500, 1000].map((bill) => (
                <button
                  key={bill}
                  type="button"
                  className="pill"
                  onClick={() => setCashAmount(String(bill))}
                >
                  ₱{bill}
                </button>
              ))}
            </div>

            <div className="summary-row">
              <span>Change</span>
              <span>{formatMoney(change)}</span>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={handleCompleteSale}
              disabled={busy || !canSell || cart.length === 0 || parsedCash < total}
            >
              {busy ? "Completing..." : "Complete Sale"}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
