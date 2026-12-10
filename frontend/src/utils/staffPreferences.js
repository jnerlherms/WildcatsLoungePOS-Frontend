// Per-device staff preferences for the Walk-in Order screen, persisted in
// localStorage alongside the other terminal preferences.

const WALKIN_KEYS = {
  quickCash: "pos_walkin_quick_cash",
  categoryDividers: "pos_walkin_category_dividers",
  categoryOrder: "pos_walkin_category_order",
  gridAlign: "pos_walkin_grid_align",
};

export const DEFAULT_WALKIN_PREFERENCES = {
  quickCash: true,
  categoryDividers: false,
  categoryOrder: "manager",
  gridAlign: "left",
};

export const CATEGORY_ORDER_OPTIONS = [
  { value: "manager", label: "Manager category order" },
  { value: "DRINK", label: "Drinks first" },
  { value: "PASTRY", label: "Pastries first" },
  { value: "ADDON", label: "Add-ons first" },
];

export const GRID_ALIGN_OPTIONS = [
  { value: "left", label: "Left side" },
  { value: "right", label: "Right side" },
];

export const CATEGORY_TYPE_LABELS = {
  DRINK: "Drinks",
  PASTRY: "Pastries",
  ADDON: "Add-ons",
  OTHER: "Other",
};

const CATEGORY_ORDERS = ["manager", "DRINK", "PASTRY", "ADDON"];

// Backend defaults unknown/blank category types to DRINK.
export function normalizeCategoryType(value) {
  const type = String(value || "").trim().toUpperCase();
  return type === "PASTRY" || type === "ADDON" ? type : "DRINK";
}

export function readWalkinPreferences() {
  try {
    const storedOrder = localStorage.getItem(WALKIN_KEYS.categoryOrder);
    const storedAlign = localStorage.getItem(WALKIN_KEYS.gridAlign);
    return {
      quickCash: localStorage.getItem(WALKIN_KEYS.quickCash) !== "false",
      categoryDividers:
        localStorage.getItem(WALKIN_KEYS.categoryDividers) === "true",
      categoryOrder: CATEGORY_ORDERS.includes(storedOrder)
        ? storedOrder
        : DEFAULT_WALKIN_PREFERENCES.categoryOrder,
      gridAlign: storedAlign === "right" ? "right" : "left",
    };
  } catch {
    return { ...DEFAULT_WALKIN_PREFERENCES };
  }
}

export function saveWalkinPreferences(preferences) {
  try {
    localStorage.setItem(
      WALKIN_KEYS.quickCash,
      String(Boolean(preferences.quickCash))
    );
    localStorage.setItem(
      WALKIN_KEYS.categoryDividers,
      String(Boolean(preferences.categoryDividers))
    );
    localStorage.setItem(
      WALKIN_KEYS.categoryOrder,
      CATEGORY_ORDERS.includes(preferences.categoryOrder)
        ? preferences.categoryOrder
        : DEFAULT_WALKIN_PREFERENCES.categoryOrder
    );
    localStorage.setItem(
      WALKIN_KEYS.gridAlign,
      preferences.gridAlign === "right" ? "right" : "left"
    );
  } catch {
    // Ignore storage failures (private mode / quota).
  }
}
