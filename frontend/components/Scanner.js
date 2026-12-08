"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Camera QR/barcode scanner (html5-qrcode). USB/Bluetooth barcode scanners act like a
 * keyboard, so the staff scan page also offers a text box that handles them.
 */
export default function Scanner({ onScan }) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const scanner = useRef(null);
  const handler = useRef(onScan);
  handler.current = onScan;

  async function stop() {
    const q = scanner.current;
    scanner.current = null;
    if (q) {
      try {
        await q.stop();
        q.clear();
      } catch {
        /* already stopped */
      }
    }
    setActive(false);
  }

  async function start() {
    setError("");
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const q = new Html5Qrcode("fm-reader");
      scanner.current = q;
      await q.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => {
          handler.current(text);
          stop();
        },
        () => {}
      );
      setActive(true);
    } catch {
      scanner.current = null;
      setError("Camera could not start (permission denied, no camera, or the page is not on https/localhost). Use the code box instead.");
    }
  }

  useEffect(() => () => void stop(), []);

  return (
    <div className="scanner">
      <div id="fm-reader" className={active ? "reader on" : "reader"} />
      {!active && <div className="reader-idle">Camera is off</div>}
      <div className="row">
        {active ? (
          <button className="btn btn-ghost" onClick={stop}>
            Stop camera
          </button>
        ) : (
          <button className="btn btn-primary" onClick={start}>
            Start camera scan
          </button>
        )}
      </div>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
