import { createPortal } from "react-dom";

export default function ImageModal({ src, title = "", onClose }) {
  if (!src) return null;
  return createPortal(
    <div
      role="dialog"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,0.85)", padding: "1rem", display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420, width: "100%", textAlign: "center" }}>
        <img
          src={src}
          alt={title}
          style={{ width: "100%", maxHeight: "75vh", objectFit: "contain", borderRadius: 16, border: "2px solid var(--accent, #D4A94E)", background: "#111" }}
        />
        {title && <p style={{ color: "#fff", fontWeight: 600, margin: ".6rem 0 .2rem" }}>{title}</p>}
        <button type="button" className="btn ghost small" onClick={onClose} style={{ marginTop: ".4rem", color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}>
          Tutup
        </button>
      </div>
    </div>,
    document.body
  );
}
