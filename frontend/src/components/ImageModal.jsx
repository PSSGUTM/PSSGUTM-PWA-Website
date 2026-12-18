import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export default function ImageModal({ src, title = "", onClose }) {
  const [zoom, setZoom] = useState(1);
  useEffect(() => { setZoom(1); }, [src]);
  if (!src) return null;
  return createPortal(
    <div
      role="dialog"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.88)", padding: "1rem", display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: "95vw", maxHeight: "95vh", width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ overflow: "auto", maxWidth: "92vw", maxHeight: "75vh", borderRadius: 12, border: "2px solid var(--accent, #D4A94E)", background: "#111", padding: 4 }}>
          <img
            src={src}
            alt={title}
            style={{
              display: "block",
              width: zoom === 1 ? "auto" : `${Math.round(zoom * 100)}%`,
              maxWidth: zoom === 1 ? "88vw" : "none",
              maxHeight: zoom === 1 ? "72vh" : "none",
              objectFit: "contain",
              margin: "0 auto",
            }}
          />
        </div>
        {title && <p style={{ color: "#fff", fontWeight: 600, margin: ".5rem 0 .2rem", textAlign: "center" }}>{title}</p>}
        <div style={{ display: "flex", gap: ".4rem", flexWrap: "wrap", justifyContent: "center", marginTop: ".35rem" }}>
          <button type="button" className="btn ghost small" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.5).toFixed(1)))} style={{ color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}>− Zoom</button>
          <button type="button" className="btn ghost small" onClick={() => setZoom(1)} style={{ color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="btn ghost small" onClick={() => setZoom((z) => Math.min(4, +(z + 0.5).toFixed(1)))} style={{ color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}>+ Zoom</button>
          <a href={src} target="_blank" rel="noopener noreferrer" className="btn ghost small" style={{ color: "#fff", borderColor: "rgba(255,255,255,0.35)", textDecoration: "none" }}>Buka Tab Baharu ↗</a>
          <button type="button" className="btn ghost small" onClick={onClose} style={{ color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}>Tutup</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
