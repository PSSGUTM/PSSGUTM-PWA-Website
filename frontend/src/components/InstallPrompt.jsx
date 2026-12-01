import { useEffect, useState } from "react";

const DISMISS_KEY = "pssgutm_install_dismissed_at";

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [isIos, setIsIos] = useState(false);
  const [iosTip, setIosTip] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.navigator?.standalone === true;
    if (standalone) return;

    try {
      const ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (ts && Date.now() - ts < 7 * 24 * 60 * 60 * 1000) return;
    } catch { /* abaikan */ }

    const ua = navigator.userAgent || "";
    const ios = /iphone|ipad|ipod/i.test(ua) && !window.MSStream;
    if (ios) {
      setIsIos(true);
      setHidden(false);
    }

    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
      setHidden(false);
    };
    const onInstalled = () => setHidden(true);

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (hidden || (!deferred && !isIos)) return null;

  const dismiss = () => {
    setHidden(true);
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* abaikan */ }
  };

  const install = async () => {
    if (deferred) {
      deferred.prompt();
      const res = await deferred.userChoice.catch(() => null);
      if (res?.outcome === "accepted") setHidden(true);
      setDeferred(null);
    } else if (isIos) {
      setIosTip((v) => !v);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        left: "0.75rem",
        right: "0.75rem",
        bottom: "calc(0.85rem + env(safe-area-inset-bottom, 0px))",
        maxWidth: 520,
        margin: "0 auto",
        zIndex: 900,
        background: "linear-gradient(135deg, #1b1111 0%, #3a1216 100%)",
        color: "#fff",
        border: "1.5px solid var(--accent, #d4a94e)",
        borderRadius: 16,
        padding: "0.75rem 0.85rem",
        boxShadow: "0 14px 34px rgba(0,0,0,0.48)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
        <img
          src="/icon-192.png"
          alt="PSSGUTM"
          style={{ width: 42, height: 42, borderRadius: 10, flexShrink: 0, background: "#fff" }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: "block", fontSize: "0.92rem", lineHeight: 1.2 }}>Pasang App PSSGUTM</b>
          <span style={{ display: "block", fontSize: "0.74rem", opacity: 0.82, marginTop: 2, lineHeight: 1.3 }}>
            Akses terus dari skrin utama telefon tanpa buka browser!
          </span>
        </div>
        <button
          type="button"
          onClick={install}
          style={{
            background: "var(--accent, #d4a94e)",
            color: "#1b1111",
            border: "none",
            borderRadius: 10,
            padding: "0.48rem 0.85rem",
            fontWeight: 700,
            fontSize: "0.82rem",
            cursor: "pointer",
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          ⬇ Pasang
        </button>
        <button
          type="button"
          aria-label="Tutup"
          onClick={dismiss}
          style={{
            background: "transparent",
            border: "none",
            color: "rgba(255,255,255,0.7)",
            fontSize: "1.05rem",
            padding: "0.2rem",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          ✕
        </button>
      </div>
      {iosTip && (
        <div style={{ marginTop: "0.55rem", paddingTop: "0.5rem", borderTop: "1px solid rgba(255,255,255,0.16)", fontSize: "0.76rem", opacity: 0.92 }}>
          Untuk iPhone/iPad: tekan ikon <b>Share (⬆️)</b> di bar bawah Safari, kemudian pilih <b>Add to Home Screen</b>.
        </div>
      )}
    </div>
  );
}
