import { useState } from "react";
import { posApi } from "../api/posApi";
import Toast, { ToastContainer } from "./Toast";

export default function SettingsPanel({ staffSession, onLogout }) {
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [pinMessage, setPinMessage] = useState({ type: "", text: "" });
  const [toast, setToast] = useState(null);

  const [soundEnabled, setSoundEnabled] = useState(() => {
    return localStorage.getItem("pos_sound_enabled") !== "false";
  });
  const [compactView, setCompactView] = useState(() => {
    return localStorage.getItem("pos_compact_view") === "true";
  });
  const [settingsSaved, setSettingsSaved] = useState(false);

  const handlePinChange = async (e) => {
    e.preventDefault();
    setPinMessage({ type: "", text: "" });
    if (!oldPin || !newPin || !confirmPin) {
      const text = "All PIN fields are required.";
      setPinMessage({ type: "error", text });
      setToast({ type: "error", message: text });
      return;
    }
    if (newPin !== confirmPin) {
      const text = "New PIN and confirmation do not match.";
      setPinMessage({ type: "error", text });
      setToast({ type: "error", message: text });
      return;
    }
    if (!/^\d{4,8}$/.test(newPin)) {
      const text = "New PIN must be 4 to 8 digits.";
      setPinMessage({ type: "error", text });
      setToast({ type: "error", message: text });
      return;
    }

    setPinLoading(true);
    try {
      await posApi.changePin(oldPin, newPin);
      setPinMessage({ type: "success", text: "PIN successfully updated!" });
      setToast({ type: "success", message: "PIN successfully updated!" });
      setOldPin("");
      setNewPin("");
      setConfirmPin("");
    } catch (err) {
      const text = err.message || "Failed to update PIN.";
      setPinMessage({ type: "error", text });
      setToast({ type: "error", message: text });
    } finally {
      setPinLoading(false);
    }
  };

  const handleSavePreferences = (e) => {
    e.preventDefault();
    localStorage.setItem("pos_sound_enabled", String(soundEnabled));
    localStorage.setItem("pos_compact_view", String(compactView));
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 3000);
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

        {pinMessage.text && (
          <div className={`alert ${pinMessage.type === "success" ? "success" : "error"}`} role="alert">
            {pinMessage.text}
          </div>
        )}

        <form onSubmit={handlePinChange} className="stack-form">
          <div className="field">
            <span>Current PIN</span>
            <input
              type="password"
              className="input"
              maxLength={8}
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value)}
              placeholder="Enter current PIN"
              required
            />
          </div>

          <div className="field">
            <span>New PIN (4–8 digits)</span>
            <input
              type="password"
              className="input"
              maxLength={8}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Enter new PIN"
              required
            />
          </div>

          <div className="field">
            <span>Confirm New PIN</span>
            <input
              type="password"
              className="input"
              maxLength={8}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              placeholder="Confirm new PIN"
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

        {settingsSaved && (
          <div className="alert success" role="alert">
            Preferences saved successfully!
          </div>
        )}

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
