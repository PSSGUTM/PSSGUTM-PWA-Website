import { useEffect, useState } from "react";
import { api } from "../api.js";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export default function PushToggle({ compact = false }) {
  const supported = typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
  const [sub, setSub] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.ready.then((reg) => reg.pushManager.getSubscription()).then(setSub).catch(() => {});
  }, [supported]);

  if (!supported) {
    if (compact) return null;
    return (
      <div className="note small" style={{ marginBottom: ".75rem" }}>
        📱 <b>Notifikasi Telefon:</b> Untuk pengguna iPhone (iOS), tekan <b>Share → Add to Home Screen</b> dan buka app dari skrin utama untuk membenarkan notifikasi.
      </div>
    );
  }

  const enable = async () => {
    setBusy(true);
    setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setMsg("Kebenaran notifikasi tidak diberikan oleh pelayar/telefon.");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      await reg.update().catch(() => {});
      const oldSub = await reg.pushManager.getSubscription().catch(() => null);
      if (oldSub) await oldSub.unsubscribe().catch(() => {});

      const { public_key } = await api.get("/push/vapid-key");
      const newSub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(public_key),
      });
      const json = newSub.toJSON();
      await api.post("/push/subscribe", { endpoint: json.endpoint, keys: json.keys });
      setSub(newSub);
      setMsg("Notifikasi telefon diaktifkan ✅");
    } catch (e) {
      const txt = String(e?.message || e || "");
      if (txt.toLowerCase().includes("push service error")) {
        setMsg("Gagal daftar servis Push telefon (FCM). Pastikan: 1) Buka melalui Chrome atau app yang dipasang (bukan browser dalam WhatsApp/Telegram), 2) Matikan VPN / Private DNS / AdGuard jika ada, 3) Cuba tutup & buka semula app, kemudian tekan Benarkan Notifikasi lagi.");
      } else {
        setMsg("Gagal aktifkan notifikasi: " + txt);
      }
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    if (!sub) return;
    setBusy(true);
    setMsg("");
    try {
      const ep = sub.endpoint;
      await sub.unsubscribe();
      await api.post("/push/unsubscribe", { endpoint: ep });
      setSub(null);
      setMsg("Notifikasi telefon dimatikan.");
    } catch (e) {
      setMsg(e.message || "Gagal");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setMsg("");
    try {
      const r = await api.post("/push/test", {});
      setMsg(r.sent > 0 ? "Notifikasi ujian dihantar ke telefon ✅" : "Tiada langganan aktif.");
    } catch (e) {
      setMsg(e.message || "Gagal");
    } finally {
      setBusy(false);
    }
  };

  const testLocal = async () => {
    try {
      if (Notification.permission !== "granted") {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") return setMsg("Kebenaran notifikasi tidak diberikan.");
      }
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification("PSSGUTM Notifikasi", {
        body: "Notifikasi tempatan berjaya dipaparkan ✅",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        data: { url: "/notis" },
      });
      setMsg("Notifikasi tempatan dihantar ✅");
    } catch (e) {
      setMsg("Gagal papar notifikasi: " + (e?.message || e));
    }
  };

  return (
    <div className="card" style={{ padding: ".75rem .9rem", marginBottom: ".75rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".6rem", flexWrap: "wrap" }}>
        <div>
          <b>🔔 Notifikasi Telefon</b>
          <div className="small muted">{sub ? "Aktif pada peranti ini (Push)" : Notification.permission === "granted" ? "Kebenaran diberi (mod tempatan sedia)" : "Terima pemberitahuan terus di skrin telefon"}</div>
        </div>
        <div style={{ display: "flex", gap: ".4rem", flexWrap: "wrap" }}>
          {!sub ? (
            <>
              <button type="button" className="btn small" disabled={busy} onClick={enable}>
                {busy ? "Memproses…" : "Benarkan Notifikasi"}
              </button>
              {Notification.permission === "granted" && (
                <button type="button" className="btn ghost small" disabled={busy} onClick={testLocal}>
                  Uji Tempatan
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="btn ghost small" disabled={busy} onClick={test}>Uji</button>
              <button type="button" className="btn ghost small" disabled={busy} onClick={disable}>Matikan</button>
            </>
          )}
        </div>
      </div>
      {msg && <p className="small muted" style={{ margin: ".35rem 0 0" }}>{msg}</p>}
    </div>
  );
}
