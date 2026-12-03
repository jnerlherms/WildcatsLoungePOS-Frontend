import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { posApi } from "../api/posApi";
import FilterSelect from "./FilterSelect";

const getTodayIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const toIsoDate = (value) => {
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, "0");
  const d = String(value.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getWeekDates = (selectedDate) => {
  const selected = new Date(`${selectedDate}T00:00:00`);
  const day = selected.getDay();
  const diff = selected.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(selected.getFullYear(), selected.getMonth(), diff);
  return Array.from({ length: 5 }, (_, index) => {
    const current = new Date(monday);
    current.setDate(monday.getDate() + index);
    return toIsoDate(current);
  });
};

const toMinutes = (value) => {
  const [hours, minutes] = String(value).split(":").map(Number);
  return hours * 60 + minutes;
};

const OPEN_MINUTE = 8 * 60;
const CLOSE_MINUTE = 19 * 60;
const LUNCH_START_MINUTE = 12 * 60;
const LUNCH_END_MINUTE = 13 * 60;

const dayLabel = (isoDate) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
  });

const HALF_HOUR_MINUTES = 30;
const HALF_UNITS_PER_HOUR = 60 / HALF_HOUR_MINUTES;

const toTimeString = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(
    minutes % 60
  ).padStart(2, "0")}`;

const formatTimeLabel = (minutes) => {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const suffix = hour < 12 ? "AM" : "PM";
  const display = hour === 12 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${display}:${String(minute).padStart(2, "0")} ${suffix}`;
};

const HOUR_LABELS = Array.from(
  { length: (CLOSE_MINUTE - OPEN_MINUTE) / 60 },
  (_, index) => {
    const start = OPEN_MINUTE + index * 60;
    const end = start + 60;
    return [
      toTimeString(start),
      toTimeString(end),
      `${formatTimeLabel(start)} – ${formatTimeLabel(end)}`,
    ];
  }
);

const LUNCH_HOUR_INDEX = HOUR_LABELS.findIndex(([start]) => start === "12:00");

const buildTimeOptions = (selected) => {
  const values = [];
  for (
    let minute = OPEN_MINUTE;
    minute <= CLOSE_MINUTE;
    minute += HALF_HOUR_MINUTES
  ) {
    values.push(toTimeString(minute));
  }
  if (selected && !values.includes(selected)) values.push(selected);
  values.sort((left, right) => toMinutes(left) - toMinutes(right));
  return values.map((value) => ({
    value,
    label: formatTimeLabel(toMinutes(value)),
  }));
};

const hashStaffName = (name) => {
  let hash = 2166136261;
  for (const char of String(name).toLowerCase()) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const staffColor = (name) => {
  const hash = hashStaffName(name);
  const hue = hash % 360;
  const saturation = 62 + ((hash >> 8) % 18);
  const lightness = 78 + ((hash >> 16) % 7);
  return {
    background: `hsl(${hue} ${saturation}% ${lightness}%)`,
    borderColor: `hsl(${hue} ${saturation - 10}% ${lightness - 18}%)`,
    color: `hsl(${hue} ${saturation}% 24%)`,
  };
};

const customColorStyle = (color) => {
  const value = String(color || "").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return staffColor("");
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  const luminance = red * 0.299 + green * 0.587 + blue * 0.114;
  return {
    background: `#${value}`,
    borderColor: `#${value}`,
    color: luminance < 150 ? "#ffffff" : "#1f2937",
  };
};

const shiftSegments = (shift) => {
  const rawStart = toMinutes(shift.startTime);
  const rawEnd = toMinutes(shift.endTime);
  const segments = [];
  const addSegment = (start, end) => {
    if (end <= start) return;
    segments.push({
      startSlot: (start - OPEN_MINUTE) / HALF_HOUR_MINUTES,
      endSlot: (end - OPEN_MINUTE) / HALF_HOUR_MINUTES,
    });
  };

  addSegment(
    Math.max(rawStart, OPEN_MINUTE),
    Math.min(rawEnd, LUNCH_START_MINUTE)
  );
  addSegment(
    Math.max(rawStart, LUNCH_END_MINUTE),
    Math.min(rawEnd, CLOSE_MINUTE)
  );

  return segments.filter((segment) => segment.endSlot > segment.startSlot);
};

function ScheduleGrid({
  days,
  shifts,
  canEdit = false,
  onEdit,
  fitToContainer = false,
  colorFor = staffColor,
}) {
  const roles = ["CASHIER", "BARISTA"];
  const singleDay = days.length === 1;
  const columnWidth = singleDay ? 150 : 110;
  const columnCount = days.length * roles.length;
  const flexibleColumns = fitToContainer || !singleDay;
  const gridStyle = {
    gridTemplateColumns: flexibleColumns
      ? `150px repeat(${columnCount}, minmax(0, 1fr))`
      : `150px repeat(${columnCount}, ${columnWidth}px)`,
    width: flexibleColumns ? "100%" : "max-content",
    minWidth: flexibleColumns ? 0 : 150 + columnCount * columnWidth,
  };

  const renderBlock = (shift, segment, segmentIndex, gridRow, gridColumn) => (
    <div
      key={`${shift.id}-${segmentIndex}`}
      className="schedule-block"
      style={{ gridRow, gridColumn, ...colorFor(shift.staffName) }}
    >
      <strong>{shift.staffName}</strong>
      {shift.coveredByName && (
        <span className="schedule-meta">Cover: {shift.coveredByName}</span>
      )}
      {canEdit && (
        <button
          type="button"
          className="btn btn-ghost btn-sm schedule-edit"
          onClick={() => onEdit(shift)}
        >
          Edit
        </button>
      )}
    </div>
  );

  return (
    <div
      className={`schedule-grid-wrap${
        flexibleColumns ? " schedule-grid-wrap-fit" : ""
      }`}
    >
      <div className="schedule-grid-table" style={gridStyle}>
        <div
          className="schedule-corner"
          style={{ gridRow: "1 / span 2", gridColumn: 1 }}
        >
          Time
        </div>
        {days.map((day, dayIndex) => (
          <div
            key={`day-${day}`}
            className="schedule-head schedule-day-head"
            style={{
              gridRow: "1 / span 2",
              gridColumn: `${2 + dayIndex * roles.length} / span ${roles.length}`,
            }}
          >
            {dayLabel(day)}
          </div>
        ))}


        {HOUR_LABELS.map(([, , label], hourIndex) => {
          const row = 3 + hourIndex * HALF_UNITS_PER_HOUR;
          const hourStart = toMinutes(HOUR_LABELS[hourIndex][0]);
          const isLunch =
            hourStart >= LUNCH_START_MINUTE && hourStart < LUNCH_END_MINUTE;
          return (
            <Fragment key={`hour-${hourIndex}`}>
              <div
                className="schedule-time"
                style={{
                  gridRow: `${row} / span ${HALF_UNITS_PER_HOUR}`,
                  gridColumn: 1,
                }}
              >
                {label}
              </div>
              {days.flatMap((day, dayIndex) =>
                roles.map((roleName, roleIndex) => (
                  <div
                    key={`${day}-${roleName}`}
                    className={`schedule-cell-base${isLunch ? " lunch" : ""}`}
                    style={{
                      gridRow: `${row} / span ${HALF_UNITS_PER_HOUR}`,
                      gridColumn: 2 + dayIndex * roles.length + roleIndex,
                    }}
                  >
                    {hourIndex === LUNCH_HOUR_INDEX ? "Lunch Break" : ""}
                  </div>
                ))
              )}
            </Fragment>
          );
        })}

        {shifts.flatMap((shift) => {
          const dayIndex = days.indexOf(shift.shiftDate);
          const roleIndex = roles.indexOf(shift.role);
          if (dayIndex < 0 || roleIndex < 0) return [];
          return shiftSegments(shift).map((segment, segmentIndex) =>
            renderBlock(
              shift,
              segment,
              segmentIndex,
              `${3 + segment.startSlot} / ${3 + segment.endSlot}`,
              2 + dayIndex * roles.length + roleIndex
            )
          );
        })}
      </div>
    </div>
  );
}

export default function StaffSchedule({ canEdit = false }) {
  const weekDates = getWeekDates(getTodayIso());
  const [day, setDay] = useState("");
  const [role, setRole] = useState("");
  const [staffName, setStaffName] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [colorMode, setColorMode] = useState("AUTO");
  const [customColor, setCustomColor] = useState("#d97706");
  const [shifts, setShifts] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [showAddShift, setShowAddShift] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [dayFilter, setDayFilter] = useState("");

  const visibleDays = dayFilter ? [dayFilter] : weekDates;
  const columnWidth = visibleDays.length === 1 ? 150 : 90;
  const gridWidth = 150 + visibleDays.length * 2 * columnWidth + 2;
  const controlsGap = 0;

  const staffNames = useMemo(
    () =>
      Array.from(
        new Set(
          shifts
            .filter(
              (shift) =>
                visibleDays.includes(shift.shiftDate)
            )
            .map((shift) => shift.staffName)
        )
      ).sort((a, b) => String(a).localeCompare(String(b))),
    [shifts, visibleDays]
  );

  const draftShift = useMemo(() => {
    if (!day || !role || !staffName.trim() || !startTime || !endTime) {
      return null;
    }
    if (endTime <= startTime) {
      return null;
    }
    return {
      id: editingShiftId ? `edit-${editingShiftId}` : "draft-shift",
      shiftDate: day,
      role,
      staffName: staffName.trim(),
      startTime,
      endTime,
      color: colorMode === "CUSTOM" ? customColor : null,
    };
  }, [
    day,
    role,
    staffName,
    startTime,
    endTime,
    colorMode,
    customColor,
    editingShiftId,
  ]);

  const previewShifts = useMemo(() => {
    const base = editingShiftId
      ? shifts.filter((shift) => String(shift.id) !== String(editingShiftId))
      : shifts;
    return draftShift ? [...base, draftShift] : base;
  }, [shifts, editingShiftId, draftShift]);

  const customColors = useMemo(() => {
    const colors = new Map();
    previewShifts.forEach((shift) => {
      if (shift.color && !colors.has(shift.staffName)) {
        colors.set(shift.staffName, customColorStyle(shift.color));
      }
    });
    return colors;
  }, [previewShifts]);

  const colorFor = useCallback(
    (name) => customColors.get(name) || staffColor(name),
    [customColors]
  );

  const loadShifts = useCallback(async () => {
    try {
      const week = getWeekDates(getTodayIso());
      const data = await posApi.getWeekShifts(week[0], week[4]);
      setShifts(data || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  const openAddShift = () => {
    setEditingShiftId(null);
    setDay("");
    setRole("");
    setColorMode("AUTO");
    setCustomColor("#d97706");
    setStaffName("");
    setShowAddShift(true);
  };

  const openEditShift = (shift) => {
    setEditingShiftId(shift.id);
    setDay(shift.shiftDate);
    setRole(shift.role);
    setStaffName(shift.staffName);
    setStartTime(String(shift.startTime).slice(0, 5));
    setEndTime(String(shift.endTime).slice(0, 5));
    if (shift.color) {
      setColorMode("CUSTOM");
      setCustomColor(shift.color);
    } else {
      setColorMode("AUTO");
      setCustomColor("#d97706");
    }
    setShowAddShift(true);
  };

  const closeShiftModal = () => {
    setShowAddShift(false);
    setEditingShiftId(null);
    setShowDeleteConfirm(false);
    setError("");
  };

  const handleDeleteShift = async () => {
    if (!editingShiftId) return;
    setSaving(true);
    setError("");
    try {
      await posApi.deleteShift(editingShiftId);
      closeShiftModal();
      await loadShifts();
    } catch (err) {
      setError(err.message);
      setShowDeleteConfirm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      shiftDate: day,
      role,
      staffName,
      startTime,
      endTime,
      color: colorMode === "CUSTOM" ? customColor : null,
    };
    try {
      if (editingShiftId) {
        await posApi.updateShift(editingShiftId, payload);
      } else {
        await posApi.createShift(payload);
      }
      setStaffName("");
      setShowAddShift(false);
      setEditingShiftId(null);
      await loadShifts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="panel schedule-panel-filtered"
      style={{
        width: `calc(${gridWidth + controlsGap}px + 2.6rem + 2px)`,
      }}
    >
      <div className="section-heading">
        <h2>Staff Schedule</h2>
        {canEdit && (
          <span className="muted">
            Assign who is on Staff 1 and Staff 2 duty for each date and time.
          </span>
        )}
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="schedule-filter">
        <div className="field">
          <span>Show Day</span>
          <FilterSelect
            value={dayFilter}
            onChange={setDayFilter}
            options={[
              { value: "", label: "All Days" },
              ...weekDates.map((date) => ({
                value: date,
                label: dayLabel(date),
              })),
            ]}
          />
        </div>

      </div>

      {canEdit && (
        <div className="schedule-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={openAddShift}
          >
            Add Shift
          </button>
          <span className="muted">
            Mon–Fri, 8am–7pm with 12pm–1pm lunch. Mock replaces current shifts.
          </span>
        </div>
      )}

      {staffNames.length > 0 && (
        <div className="schedule-legend">
          {staffNames.map((name) => (
            <span key={name} className="schedule-legend-item">
              <span
                className="schedule-legend-dot"
                style={colorFor(name)}
                aria-hidden="true"
              />
              {name}
            </span>
          ))}
        </div>
      )}

      <ScheduleGrid
        days={visibleDays}
        shifts={shifts}
        canEdit={canEdit}
        onEdit={openEditShift}
        colorFor={colorFor}
      />

      {showAddShift && canEdit && (
        <div className="modal-backdrop" onClick={() => setShowAddShift(false)}>
          <div
            className={`modal ${day ? "modal-compact" : "modal-wide"}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>{editingShiftId ? "Edit Shift" : "Add Shift"}</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={closeShiftModal}
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="add-shift-modal-body">
              <div className="modal-form-grid">
                <div className="field">
                  <span>Day</span>
                  <FilterSelect
                    value={day}
                    onChange={setDay}
                    ariaLabel="Day"
                    options={[
                      { value: "", label: "Day not selected" },
                      ...weekDates.map((date) => ({
                        value: date,
                        label: dayLabel(date),
                      })),
                    ]}
                  />
                </div>
                <div className="field">
                  <span>Role</span>
                  <FilterSelect
                    value={role}
                    onChange={setRole}
                    ariaLabel="Role"
                    options={[
                      { value: "", label: "Role not selected" },
                      { value: "CASHIER", label: "Staff 1" },
                      { value: "BARISTA", label: "Staff 2" },
                    ]}
                  />
                </div>
                <label className="field">
                  <span>Staff Name</span>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Anna"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    required
                  />
                </label>
                <div className="field">
                  <span>Start Time</span>
                  <FilterSelect
                    value={startTime}
                    onChange={setStartTime}
                    ariaLabel="Start Time"
                    options={buildTimeOptions(startTime)}
                  />
                </div>
                <div className="field">
                  <span>End Time</span>
                  <FilterSelect
                    value={endTime}
                    onChange={setEndTime}
                    ariaLabel="End Time"
                    options={buildTimeOptions(endTime)}
                  />
                </div>
                <div className="field">
                  <span>Color</span>
                  <FilterSelect
                    value={colorMode}
                    onChange={setColorMode}
                    ariaLabel="Color"
                    options={[
                      { value: "AUTO", label: "Auto" },
                      { value: "CUSTOM", label: "Custom" },
                    ]}
                  />
                </div>
                {colorMode === "CUSTOM" && (
                  <label className="field">
                    <span>Custom Color</span>
                    <input
                      type="color"
                      className="input color-input"
                      value={customColor}
                      onChange={(e) => setCustomColor(e.target.value)}
                    />
                  </label>
                )}
              </div>

              <div className="schedule-preview">
                <span className="muted">
                  {`${day ? dayLabel(day) : "Full week"} • ${
                    role === "CASHIER" ? "Staff 1" : role === "BARISTA" ? "Staff 2"
                        : "All roles"
                  } schedule`}
                </span>
                <ScheduleGrid
                  days={day ? [day] : weekDates}
                  shifts={previewShifts}
                  canEdit={false}
                  fitToContainer
                  colorFor={colorFor}
                />
              </div>
              </div>

              <div className="modal-actions">
                {editingShiftId ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={saving}
                  >
                    Delete Shift
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={closeShiftModal}
                  >
                    Cancel
                  </button>
                )}
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving
                    ? "Saving..."
                    : editingShiftId
                      ? "Save Changes"
                      : "Add Shift"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div
          className="modal-backdrop"
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            className="modal modal-compact"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>Delete Shift?</h3>
            </div>
            <p>Are you sure you want to delete this shift? This cannot be undone.</p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowDeleteConfirm(false)}
              >
                Keep Shift
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleDeleteShift}
                disabled={saving}
              >
                {saving ? "Deleting..." : "Delete Shift"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
