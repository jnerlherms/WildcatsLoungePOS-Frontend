import { useState } from "react";
import { posApi } from "../api/posApi";
import Toast, { ToastContainer } from "./Toast";

export default function SettingsPanel({ staffSession, onLogout }) {
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const [soundEnabled, setSoundEnabled] = useState(() => {
    return localStorage.getItem("pos_sound_enabled") !== "false";
  });
  const [compactView, setCompactView] = useState(() => {
    return localStorage.getItem("pos_compact_view") === "true";
  });

  const handlePinChange = async (e) => {
    e.preventDefault();
    if (!oldPin || !newPin || !confirmPin) {
      setToast({ type: "error", message: "All PIN fields are required." });
      return;
    }
    if (newPin !== confirmPin) {
      setToast({ type: "error", message: "New PIN and confirmation do not match." });
      return;
    }
    if (!/^\d{4,8}$/.test(newPin)) {
      setToast({ type: "error", message: "New PIN must be 4 to 8 digits." });
      return;
    }

    setPinLoading(true);
    try {
      await posApi.changePin(oldPin, newPin);
      setToast({ type: "success", message: "PIN successfully updated!" });
      setOldPin("");
      setNewPin("");
      setConfirmPin("");
    } catch (err) {
      setToast({ type: "error", message: err.message || "Failed to update PIN." });
    } finally {
      setPinLoading(false);
    }
  };

  const handleSavePreferences = (e) => {
    e.preventDefault();
    localStorage.setItem("pos_sound_enabled", String(soundEnabled));
    localStorage.setItem("pos_compact_view", String(compactView));
    setToast({ type: "success", message: "Preferences saved successfully!" });
  };

  return (
    <div className="barista-wrap" style={{ maxWidth: "800px", margin: "0 auto" }}>
      <ToastContainer>
        {toast && (
          <Toast
            type={toast.type}
            message={toast.message}
            onClose={() => setToast(null)}
          />
        )}
      </ToastContainer>
      <div className="section-heading">
        <h2>Settings</h2>
        <span className="muted">Manage your security PIN, notification preferences, and session info.</span>
      </div>

      {/* Change PIN Section */}
      <section className="panel" style={{ marginBottom: "1.5rem" }}>
        <h3>Change Security PIN</h3>
        <p className="muted" style={{ marginBottom: "1rem" }}>
          Update your 4 to 8 digit staff login PIN used for terminal and order authorization.
        </p>



        <form onSubmit={handlePinChange} className="stack-form" autoComplete="off">
          <div className="field">
            <span>Current PIN</span>
            <input
              type="text"
              className="input pin-masked"
              inputMode="numeric"
              maxLength={8}
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="Enter current PIN"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              name="pos-current-pin"
              required
            />
          </div>

          <div className="field">
            <span>New PIN (4–8 digits)</span>
            <input
              type="text"
              className="input pin-masked"
              inputMode="numeric"
              maxLength={8}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="Enter new PIN"
              autoComplete="new-password"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              name="pos-new-pin"
              required
            />
          </div>

          <div className="field">
            <span>Confirm New PIN</span>
            <input
              type="text"
              className="input pin-masked"
              inputMode="numeric"
              maxLength={8}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="Confirm new PIN"
              autoComplete="new-password"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-form-type="other"
              name="pos-confirm-new-pin"
              required
            />
          </div>

          <div className="modal-actions" style={{ justifyContent: "flex-start", marginTop: "0.5rem" }}>
            <button type="submit" className="btn btn-primary" disabled={pinLoading}>
              {pinLoading ? "Updating PIN..." : "Update PIN"}
            </button>
          </div>
        </form>
      </section>

      {/* Preferences Section */}
      <section className="panel" style={{ marginBottom: "1.5rem" }}>
        <h3>Terminal & Notification Preferences</h3>
        <p className="muted" style={{ marginBottom: "1rem" }}>
          Customize audio alerts and interface display options for this device.
        </p>



        <form onSubmit={handleSavePreferences} className="stack-form">
          <label style={{ display: "flex", alignItems: "center", gap: "0.75rem", cursor: "pointer", marginBottom: "0.75rem" }}>
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              style={{ width: "1.2rem", height: "1.2rem", accentColor: "var(--caramel)" }}
            />
            <div>
              <strong>Enable Sound Alerts</strong>
              <div className="muted" style={{ fontSize: "0.85rem" }}>Play alert chime when new online orders or status updates arrive.</div>
            </div>
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: "0.75rem", cursor: "pointer", marginBottom: "1rem" }}>
            <input
              type="checkbox"
              checked={compactView}
              onChange={(e) => setCompactView(e.target.checked)}
              style={{ width: "1.2rem", height: "1.2rem", accentColor: "var(--caramel)" }}
            />
            <div>
              <strong>Compact Order View</strong>
              <div className="muted" style={{ fontSize: "0.85rem" }}>Show denser item cards in queues and order lists.</div>
            </div>
          </label>

          <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
            <button type="submit" className="btn btn-secondary">
              Save Preferences
            </button>
          </div>
        </form>
      </section>

      {/* Session & Security Info */}
      <section className="panel">
        <h3>Current Staff Session</h3>
        <div className="order-void-summary" style={{ marginTop: "0.75rem" }}>
          <div className="summary-row">
            <span>Staff Name</span>
            <strong>{staffSession?.name || "-"}</strong>
          </div>
          <div className="summary-row">
            <span>Role / Permissions</span>
            <strong>{staffSession?.role || "-"}</strong>
          </div>
          <div className="summary-row">
            <span>Session Status</span>
            <span className="badge success">ACTIVE</span>
          </div>
        </div>

        <div className="modal-actions" style={{ justifyContent: "flex-start", marginTop: "1rem" }}>
          <button type="button" className="btn btn-danger" onClick={onLogout}>
            Lock Terminal / Logout
          </button>
        </div>
      </section>
    </div>
  );
}
