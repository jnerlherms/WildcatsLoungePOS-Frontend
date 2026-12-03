import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { posApi } from "../api/posApi";

export default function MenuQrPanel() {
  const [baseOrigin, setBaseOrigin] = useState(() => window.location.origin);
  const [qrToken, setQrToken] = useState("cafe-qr");
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    posApi
      .getQrToken()
      .then((res) => {
        if (res?.token) setQrToken(res.token);
      })
      .catch(() => {});
  }, []);

  const fullQrMenuUrl = `${baseOrigin.replace(/\/+$/, "")}/menu?qr=${encodeURIComponent(qrToken)}`;

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const res = await posApi.regenerateQrToken();
      if (res?.token) setQrToken(res.token);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <section className="panel qr-panel">
      <h2>Customer Menu QR Code</h2>
      <p className="muted">
        Customers can only access the menu by scanning this QR code. To test
        from a phone on the same Wi-Fi, replace <code>localhost</code> with your
        computer&apos;s local IP address.
      </p>

      <label className="field qr-url-field">
        <span>Frontend Host URL</span>
        <input
          type="text"
          className="input"
          value={baseOrigin}
          onChange={(event) => setBaseOrigin(event.target.value)}
        />
      </label>

      <div className="qr-box">
        <div className="qr-frame">
          <QRCodeSVG value={fullQrMenuUrl} size={220} />
        </div>
        <strong>Scan to Open Wildcats Lounge Menu</strong>
        <span className="muted">{fullQrMenuUrl}</span>
      </div>

      <div className="form-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => window.print()}
        >
          Print QR Code
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={handleRegenerate}
          disabled={regenerating}
        >
          {regenerating ? "Regenerating..." : "Regenerate QR Token"}
        </button>
        <a
          href={fullQrMenuUrl}
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost"
        >
          Simulate QR Scan
        </a>
      </div>
    </section>
  );
}
