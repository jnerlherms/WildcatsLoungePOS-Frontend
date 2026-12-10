// Staff preferences are stored on the staff user account (backend) so they
// follow the account across devices. A per-staff localStorage cache is kept so
// the UI can render immediately and still work while offline.

export const DEFAULT_STAFF_PREFERENCES = {
  quickCash: true,
  categoryDividers: false,
  categoryOrder: "manager",
  gridAlign: "left",
  soundEnabled: true,
  compactView: false,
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
const CACHE_PREFIX = "pos_staff_preferences_";

// Backend defaults unknown/blank category types to DRINK.
export function normalizeCategoryType(value) {
  const type = String(value || "").trim().toUpperCase();
  return type === "PASTRY" || type === "ADDON" ? type : "DRINK";
}

export function normalizeStaffPreferences(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    quickCash: source.quickCash !== false,
    categoryDividers: source.categoryDividers === true,
    categoryOrder: CATEGORY_ORDERS.includes(source.categoryOrder)
      ? source.categoryOrder
      : DEFAULT_STAFF_PREFERENCES.categoryOrder,
    gridAlign: source.gridAlign === "right" ? "right" : "left",
    soundEnabled: source.soundEnabled !== false,
    compactView: source.compactView === true,
  };
}

export function readCachedStaffPreferences(staffId) {
  try {
    if (staffId == null) return { ...DEFAULT_STAFF_PREFERENCES };
    const raw = localStorage.getItem(`${CACHE_PREFIX}${staffId}`);
    if (!raw) return { ...DEFAULT_STAFF_PREFERENCES };
    return normalizeStaffPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_STAFF_PREFERENCES };
  }
}

export function cacheStaffPreferences(staffId, preferences) {
  try {
    if (staffId == null) return;
    localStorage.setItem(
      `${CACHE_PREFIX}${staffId}`,
      JSON.stringify(normalizeStaffPreferences(preferences))
    );
  } catch {
    // Ignore storage failures (private mode / quota).
  }
}
