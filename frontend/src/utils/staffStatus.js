export const getTodayIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const toMinutes = (value) => {
  if (!value) return 0;
  const [hours, minutes] = String(value).split(":").map(Number);
  return hours * 60 + minutes;
};

const currentMinutes = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};

const sameName = (left, right) =>
  String(left || "").trim().toLowerCase() ===
  String(right || "").trim().toLowerCase();

export const formatStaffOnDuty = (active) => {
  const cashier = String(active?.CASHIER || "").trim();
  const barista = String(active?.BARISTA || "").trim();
  if (cashier && barista) {
    return sameName(cashier, barista) ? cashier : `${cashier} and ${barista}`;
  }
  return cashier || barista || "";
};

export const getCashierBaristaNames = (shifts = []) =>
  [
    ...new Set(
      shifts
        .filter((shift) =>
          ["CASHIER", "BARISTA"].includes(String(shift.role || "").toUpperCase())
        )
        .map((shift) => String(shift.staffName || "").trim())
        .filter(Boolean)
    ),
  ].sort((a, b) => a.localeCompare(b));

export const isLunchBreakAt = (date = new Date()) => {
  const minutes = date.getHours() * 60 + date.getMinutes();
  return minutes >= 720 && minutes < 780;
};

export const isOrderHeldForLunch = (order, now = Date.now()) =>
  Boolean(
    order?.prepareAfter && new Date(order.prepareAfter).getTime() > now
  );

export const isRoleCover = (role, staffName, shifts, records) => {
  if (!staffName) return false;

  const active = records.find(
    (record) =>
      record.role === role &&
      !record.timeOut &&
      sameName(record.staffName, staffName)
  );
  if (!active) return false;

  const shift = shifts.find(
    (item) =>
      item.shiftDate === active.attendanceDate &&
      item.role === role &&
      toMinutes(item.startTime) <= toMinutes(active.timeIn) &&
      toMinutes(active.timeIn) < toMinutes(item.endTime)
  );
  if (!shift) return false;

  return !sameName(shift.staffName, staffName);
};

export const isRoleOvertime = (role, staffName, shifts, records) => {
  if (!staffName) return false;

  const today = getTodayIso();
  const now = currentMinutes();
  const active = records.find(
    (record) =>
      record.role === role &&
      !record.timeOut &&
      sameName(record.staffName, staffName)
  );
  if (!active) return false;

  const shift = shifts.find(
    (item) =>
      item.shiftDate === today &&
      item.role === role &&
      toMinutes(item.startTime) <= now &&
      toMinutes(item.endTime) > toMinutes(active.timeIn)
  );
  if (!shift) return false;
  if (sameName(shift.coveredByName, staffName)) return false;

  return now > toMinutes(shift.endTime);
};
