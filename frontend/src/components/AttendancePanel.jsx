import { useCallback, useEffect, useMemo, useState } from "react";
import { posApi } from "../api/posApi";
import { isRoleOvertime } from "../utils/staffStatus";

const getTodayIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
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
    const y = current.getFullYear();
    const m = String(current.getMonth() + 1).padStart(2, "0");
    const d = String(current.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  });
};

const toMinutes = (value) => {
  if (!value) return 0;
  const [hours, minutes] = String(value).split(":").map(Number);
  return hours * 60 + minutes;
};

const formatClock = (value) => String(value || "").slice(0, 5) || "-";

const formatDuration = (timeIn, timeOut) => {
  if (!timeIn) return "-";
  const end = timeOut ? toMinutes(timeOut) : Math.floor(Date.now() / 60000) % 1440;
  const minutes = Math.max(0, end - toMinutes(timeIn));
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
};

const roleLabel = (role) => (role === "CASHIER" ? "Staff 1" : "Staff 2");
const attendanceRoleLabel = (role) => (role === "BARISTA" ? "Barista" : "Cashier");
const NOTIFICATION_MS = 4000;

const currentMinutes = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};

const CAFE_CLOSING_MINUTES = 19 * 60;

export default function AttendancePanel() {
  const today = getTodayIso();
  const [role, setRole] = useState("CASHIER");
  const [staffName, setStaffName] = useState(
    () => localStorage.getItem("pos_cashier_name") || ""
  );
  const [pin, setPin] = useState("");
  const [shifts, setShifts] = useState([]);
  const [records, setRecords] = useState([]);
  const [error, setError] = useState("");
  const [errorKey, setErrorKey] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [modalRole, setModalRole] = useState(null);
  const [pinError, setPinError] = useState(false);
  const [pinShake, setPinShake] = useState(0);

  const showError = (message) => {
    setError(message);
    setErrorKey((value) => value + 1);
  };

  useEffect(() => {
    if (!error) return undefined;
    const timer = setTimeout(() => {
      setError("");
      setPinError(false);
    }, NOTIFICATION_MS);
    return () => clearTimeout(timer);
  }, [error, errorKey]);

  const load = useCallback(async () => {
    try {
      setLoadError("");
      const week = getWeekDates(today);
      const [shiftData, attendanceData] = await Promise.all([
        posApi.getWeekShifts(week[0], week[4]),
        posApi.getAttendance(today),
      ]);
      setShifts(shiftData || []);
      setRecords(attendanceData || []);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [today]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!modalRole) return;
    const onKeyDown = (e) => { if (e.key === "Escape") setModalRole(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalRole]);

  const activeRecord = useMemo(
    () => records.find((record) => record.role === role && !record.timeOut),
    [records, role]
  );

  const activeOvertime = useMemo(
    () =>
      activeRecord
        ? isRoleOvertime(role, activeRecord.staffName, shifts, records)
        : false,
    [activeRecord, role, shifts, records]
  );

  const staffOptions = useMemo(
    () =>
      Array.from(
        new Set(
          shifts
            .filter((shift) =>
              ["CASHIER", "BARISTA"].includes(
                String(shift.role || "").toUpperCase()
              )
            )
            .map((shift) => shift.staffName)
            .filter(Boolean)
        )
      ).sort((a, b) => String(a).localeCompare(String(b))),
    [shifts, role]
  );

  const isValidStaffName = staffOptions.some(
    (name) => name.toLowerCase() === staffName.trim().toLowerCase()
  );

  const coverageFor = useCallback(
    (record) => {
      const shift = shifts.find(
        (item) =>
          item.shiftDate === record.attendanceDate &&
          item.role === record.role &&
          toMinutes(item.startTime) <= toMinutes(record.timeIn) &&
          toMinutes(record.timeIn) < toMinutes(item.endTime)
      );
      if (!shift) return "";
      if (String(shift.staffName).toLowerCase() === String(record.staffName).toLowerCase()) {
        return "";
      }
      return `Covering ${shift.staffName}`;
    },
    [shifts]
  );

  const activeCover = Boolean(
    activeRecord && !activeOvertime && coverageFor(activeRecord)
  );

  const staffRoleCodeForName = (name, preferredRole = role) => {
    const normalizedName = String(name || "").trim().toLowerCase();
    const matching = shifts.filter(
      (item) =>
        String(item.staffName || "").trim().toLowerCase() === normalizedName
    );
    if (matching.length === 0) return preferredRole;

    const sameDay = matching.filter((item) => item.shiftDate === today);
    const preferred = String(preferredRole).toUpperCase();
    const selected =
      sameDay.find(
        (item) => String(item.role || "").toUpperCase() === preferred
      ) ||
      sameDay[0] ||
      matching.find(
        (item) => String(item.role || "").toUpperCase() === preferred
      ) ||
      matching[0];
    return String(selected.role || "").toUpperCase() === "BARISTA"
      ? "BARISTA"
      : "CASHIER";
  };

  const staffRoleLabel = (record) => {
    const staffName = String(record.staffName || "").trim().toLowerCase();
    const matching = shifts.filter(
      (item) => String(item.staffName || "").trim().toLowerCase() === staffName
    );
    if (matching.length === 0) return roleLabel(record.role);

    const roleText = (role) =>
      String(role || "").toUpperCase() === "BARISTA" ? "Barista" : "Cashier";

    const inMinutes = toMinutes(record.timeIn);
    const active = matching.find(
      (item) =>
        item.shiftDate === record.attendanceDate &&
        toMinutes(item.startTime) <= inMinutes &&
        inMinutes < toMinutes(item.endTime)
    );
    if (active) return roleText(active.role);

    const sameDay = matching.find((item) => item.shiftDate === record.attendanceDate);
    if (sameDay) return roleText(sameDay.role);

    const baristaCount = matching.filter(
      (item) => String(item.role || "").toUpperCase() === "BARISTA"
    ).length;
    const cashierCount = matching.length - baristaCount;
    return baristaCount >= cashierCount ? "Barista" : "Cashier";
  };

  const buildRoleOverview = useCallback(
    (roleName) => {
      const afterClosing = currentMinutes() >= CAFE_CLOSING_MINUTES;
      const roleRecords = records
        .filter((record) => record.role === roleName)
        .sort((a, b) => toMinutes(b.timeIn) - toMinutes(a.timeIn));
      const record =
        roleRecords.find((item) => !item.timeOut) || roleRecords[0] || null;
      if (!record) {
        return {
          role: roleName,
          name: afterClosing ? "-" : "No Staff Timed In",
          staffRole: "-",
          time: "-",
          schedule: "-",
          label: "No Staff Timed In",
          tone: "empty",
        };
      }

      const endMinutes = record.timeOut
        ? toMinutes(record.timeOut)
        : currentMinutes();
      const shift = shifts.find(
        (item) =>
          item.shiftDate === record.attendanceDate &&
          item.role === roleName &&
          toMinutes(item.startTime) < endMinutes &&
          toMinutes(item.endTime) > toMinutes(record.timeIn)
      );
      const isOverridden = Boolean(record.overridden);
      const hideAfterClosing = afterClosing && !isOverridden;
      const isCover = Boolean(!record.timeOut && coverageFor(record));
      const overtime =
        !!shift && !isCover && endMinutes > toMinutes(shift.endTime);
      const tone = isOverridden
        ? record.timeOut
          ? "out"
          : "override"
        : overtime
          ? "overtime"
          : isCover
            ? "cover"
            : record.timeOut
              ? "out"
              : "active";
      const label = isOverridden
        ? "Override"
        : overtime
          ? "Overtime"
          : isCover
            ? "Cover Shift"
            : record.timeOut
              ? "Timed Out"
              : "Timed In";

      return {
        role: roleName,
        name: hideAfterClosing ? "-" : record.staffName,
        staffRole: hideAfterClosing ? "-" : staffRoleLabel(record),
        time: hideAfterClosing
          ? "-"
          : record.timeOut
            ? `Out ${formatClock(record.timeOut)}`
            : `In ${formatClock(record.timeIn)}`,
        schedule: afterClosing
          ? "-"
          : shift
            ? `${formatClock(shift.startTime)} - ${formatClock(shift.endTime)}`
            : "-",
        label,
        tone,
      };
    },
    [records, shifts, coverageFor]
  );

  const overview = ["CASHIER", "BARISTA"].map(buildRoleOverview);

  const triggerPinError = (msg = "") => { showError(msg); setPinError(true); setPinShake((n) => n + 1); };
  const handlePinChange = (e) => { setPin(e.target.value.replace(/\D/g, "").slice(0, 4)); if (pinError) { setPinError(false); setError(""); } };

  const selectRole = (nextRole) => {
    setRole(nextRole);
    setStaffName(localStorage.getItem(`pos_${nextRole.toLowerCase()}_name`) || "");
    setPin("");
    setPinError(false);
    setError("");
    setNotice("");
    setModalRole(nextRole);
  };

  const handleStaffNameChange = (event) => {
    setStaffName(event.target.value);
  };

  const handleClockIn = async () => {
    if (activeRecord) {
        showError(`${attendanceRoleLabel(role)} is already timed in. Clock out first.`);
      return;
    }
    if (!staffName.trim()) {
      showError("Enter your name before timing in.");
      return;
    }
    if (!isValidStaffName) {
      showError(`${staffName.trim()} is not in the staff schedule.`);
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      triggerPinError("");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const selectedRole = staffRoleCodeForName(staffName.trim(), role);
      const latestRecords = await posApi.getAttendance(today);
      setRecords(latestRecords || []);
      if (
        latestRecords.some(
          (record) => record.role === selectedRole && !record.timeOut
        )
      ) {
        showError(`${attendanceRoleLabel(selectedRole)} is already timed in. Clock out first.`);
        return;
      }
      const saved = await posApi.clockIn({
        role: selectedRole,
        staffName: staffName.trim(),
        pin,
      });
      localStorage.setItem(
        `pos_${String(saved.role || selectedRole).toLowerCase()}_name`,
        saved.staffName
      );
      setPin("");
    setPinError(false);
      setModalRole(null);
      setNotice(`${saved.staffName} clocked in at ${formatClock(saved.timeIn)}.`);
      await load();
    } catch (err) {
      showError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!/^\d{4}$/.test(pin)) {
      triggerPinError("");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const targetName = staffName.trim() || activeRecord?.staffName || "";
      const selectedRole = targetName
        ? staffRoleCodeForName(targetName, role)
        : role;
      const saved = await posApi.clockOut({
        role: selectedRole,
        staffName: targetName,
        pin,
      });
      setPin("");
    setPinError(false);
      setModalRole(null);
      setNotice(`${saved.staffName} clocked out at ${formatClock(saved.timeOut)}.`);
      await load();
    } catch (err) {
      showError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel attendance-panel">
      <div className="section-heading">
        <h2>Time In / Time Out</h2>
        <span className="muted">
          Coverage is detected automatically from the person present at that time.
        </span>
      </div>

      {!modalRole && loadError && <div className="alert error">{loadError}</div>}
      {notice && <div className="alert info">{notice}</div>}
      {error && (
        <div key={errorKey} className="attendance-notification" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="attendance-notification-close"
            aria-label="Dismiss notification"
            onClick={() => {
              setError("");
              setPinError(false);
            }}
          >
            X
          </button>
          <span className="attendance-notification-line" />
        </div>
      )}

      <div className="attendance-overview">
        {overview.map((item) => (
          <button
            key={item.role}
            type="button"
            className={`attendance-overview-card ${item.tone}${
              role === item.role ? " selected-role" : ""
            }`}
            onClick={() => selectRole(item.role)}
          >
            <div className="attendance-overview-head">
              <strong>{roleLabel(item.role)}</strong>
              <span className="attendance-overview-badge">{item.label}</span>
            </div>
            <div className="attendance-overview-name">{item.name}</div>
            <div className="muted">{item.time}</div>
            <div className="muted">Scheduled: {item.schedule}</div>
          </button>
        ))}
      </div>

      {modalRole && (
        <div className="modal-backdrop">
          <div className="modal modal-compact">
            <div className="modal-header">
              <h3>{roleLabel(modalRole)} Time In / Time Out</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModalRole(null)}>X</button>
            </div>
            <div className="stack-form">
              <label className="field">
                <span>{roleLabel(role)} Name</span>
                <input
                  type="text"
                  className="input"
                  list={activeRecord ? undefined : "attendance-staff-options"}
                  placeholder="e.g. Anna"
                  value={staffName}
                  onChange={handleStaffNameChange}
                  disabled={!!activeRecord}
                  readOnly={!!activeRecord}
                />
                <datalist id="attendance-staff-options">
                  {staffOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </label>
              <label className="field">
                <span>{roleLabel(role)} PIN</span>
                <input
                  key={pinShake}
                  type="text"
                  autoComplete="off"
                  data-lpignore="true"
                  className={`input pin-masked${pinError ? " pin-input-error pin-shake" : ""}`}
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="4-digit PIN"
                  value={pin}
                  onChange={handlePinChange}
                />
                <span className="field-note">Default PIN is 1234.</span>
              </label>
              <div
                className={`input attendance-status-value${
                  activeRecord ? " active" : ""
                }${activeOvertime ? " overtime" : ""}${activeCover ? " cover" : ""}`}
              >
                {activeRecord
                  ? `${activeRecord.staffName} - In ${formatClock(activeRecord.timeIn)}`
                  : `No ${roleLabel(role).toLowerCase()} clocked in`}
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-primary" onClick={handleClockIn} disabled={busy || !!activeRecord || !isValidStaffName}>
                  {busy ? "Saving..." : "Time In"}
                </button>
                <button type="button" className="btn btn-ghost" onClick={handleClockOut} disabled={busy || !activeRecord}>
                  Time Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="section-heading attendance-list-heading">
        <h3>Today's Attendance</h3>
        <span className="muted">{today}</span>
      </div>

      {records.length === 0 ? (
        <div className="empty-state panel">
          <p>No time in records for today yet.</p>
        </div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Time In</th>
              <th>Time Out</th>
              <th>Duration</th>
              <th>Coverage</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td><strong>{record.staffName}</strong></td>
                <td>{formatClock(record.timeIn)}</td>
                <td>{formatClock(record.timeOut)}</td>
                <td>{formatDuration(record.timeIn, record.timeOut)}</td>
                <td>
                  {record.overridden ? (
                    <span className="badge info">Override</span>
                  ) : coverageFor(record) ? (
                    <span className="badge warning">{coverageFor(record)}</span>
                  ) : (
                    <span className="badge success">Scheduled</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}