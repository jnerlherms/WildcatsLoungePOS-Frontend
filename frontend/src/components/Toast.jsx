import { useEffect } from "react";

export function ToastContainer({ children }) {
  return <div className="app-notification-container">{children}</div>;
}

export default function Toast({
  message,
  type = "error",
  success = false,
  onClose,
  duration = 4000,
}) {
  useEffect(() => {
    if (!message || !onClose || !duration) return undefined;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, onClose, duration]);

  if (!message) return null;

  const isSuccess = success || type === "success";
  return (
    <div
      className={`app-notification${isSuccess ? " success" : ""}`}
      role={isSuccess ? "status" : "alert"}
    >
      <span>{message}</span>
      <button
        type="button"
        className="app-notification-close"
        aria-label="Dismiss notification"
        onClick={onClose}
      >
        x
      </button>
      <span
        className="app-notification-line"
        style={{ animationDuration: `${duration}ms` }}
      />
    </div>
  );
}
