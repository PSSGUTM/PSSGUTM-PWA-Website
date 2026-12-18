import { useEffect, useState } from "react";
import { api, fmtDate } from "../api.js";
import { useToast } from "../components/Toast.jsx";

const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

const STATUS_META = {
  paid: { label: "Selesai", cls: "ok", icon: "✓" },
  pending: { label: "Menunggu Semakan", cls: "warn", icon: "⏳" },
  unpaid: { label: "Belum Bayar", cls: "bad", icon: "!" },
  rejected: { label: "Ditolak", cls: "bad", icon: "✕" },
  waived: { label: "Dikecualikan", cls: "muted", icon: "—" },
};

export default function StatusKewangan() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [payInfo, setPayInfo] = useState(null);
  const [qrUrl, setQrUrl] = useState("");
  const [showQr, setShowQr] = useState(false);
  const [openSess, setOpenSess] = useState({});
  const [paying, setPaying] = useState(null); // { id, title, amount }
  const [method, setMethod] = useState("QR DuitNow");
  const [note, setNote] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    api.get("/persatuan/my-charges").then((d) => {
      setData(d);
      if (d.sessions?.length) {
        setOpenSess((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const firstOutstanding = d.sessions.find((s) => s.outstanding > 0) || d.sessions[0];
          return firstOutstanding ? { [firstOutstanding.session]: true } : {};
        });
      }
    }).catch((e) => toast(e.message));
    api.get("/persatuan/finance-payment-info").then((info) => {
      setPayInfo(info);
      if (info.has_qr) {
        api.blobUrl("/persatuan/finance-payment-info/qr").then(setQrUrl).catch(() => setQrUrl(""));
      }
    }).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const viewReceipt = async (cid) => {
    try {
      const u = await api.blobUrl(`/persatuan/charges/${cid}/receipt`);
      window.open(u, "_blank");
    } catch (e) {
      toast(e.message || "Gagal buka resit");
    }
  };

  const submitPay = async (e) => {
    e.preventDefault();
    if (!paying) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("method", method);
      form.append("note", note);
      if (file) form.append("file", file);
      const authData = JSON.parse(localStorage.getItem("pssgutm_auth") || "{}");
      const r = await fetch(`${BASE}/persatuan/my-charges/${paying.id}/pay`, {
        method: "POST",
        headers: { Authorization: `Bearer ${authData.token}` },
        body: form,
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.detail || "Gagal menghantar bukti bayaran");
      }
      toast("Bukti bayaran dihantar untuk semakan ✅");
      setPaying(null);
      setNote("");
      setFile(null);
      load();
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <p className="muted">Memuatkan status kewangan…</p>;

  const sessions = data.sessions || [];
  const totalOut = Number(data.total_outstanding || 0);
  const grandTotal = sessions.reduce((acc, s) => acc + Number(s.total || 0), 0);
  const grandPaid = sessions.reduce((acc, s) => acc + Number(s.paid || 0), 0);
  const pct = grandTotal > 0 ? Math.min(100, Math.round((grandPaid / grandTotal) * 100)) : 100;

  let cntPaid = 0, cntPending = 0, cntUnpaid = 0;
  sessions.forEach((s) => (s.items || []).forEach((it) => {
    if (it.status === "paid" || it.status === "waived") cntPaid++;
    else if (it.status === "pending") cntPending++;
    else cntUnpaid++;
  }));

  return (
    <div className="fin-wrap">
      {/* Hero Summary Card */}
      <div className="fin-hero">
        <div className="fin-hero-top">
          <span className="fin-hero-tag">STATUS KEWANGAN AHLI</span>
          <span className={`fin-hero-pill ${totalOut <= 0 ? "clear" : "due"}`}>
            {totalOut <= 0 ? "✓ Tiada Tunggakan" : `${cntUnpaid + cntPending} Bil Aktif`}
          </span>
        </div>
        <div className="fin-hero-amt">
          <small>RM</small> {totalOut.toFixed(2)}
        </div>
        <div className="fin-hero-sub">Jumlah Tunggakan Semasa</div>

        <div className="fin-progress-wrap">
          <div className="fin-progress-bar">
            <div className="fin-progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <div className="fin-progress-meta">
            <span>Dibayar: <b>RM {grandPaid.toFixed(2)}</b></span>
            <span>{pct}% selesai</span>
          </div>
        </div>

        <div className="fin-stats-row">
          <div className="fin-stat">
            <b>{cntUnpaid}</b>
            <small>Belum Bayar</small>
          </div>
          <div className="fin-stat">
            <b>{cntPending}</b>
            <small>Disemak</small>
          </div>
          <div className="fin-stat">
            <b>{cntPaid}</b>
            <small>Selesai</small>
          </div>
        </div>
      </div>

      {/* Modal / Form Muat Naik Bukti Bayaran */}
      {paying && (
        <form className="card fin-pay-box" onSubmit={submitPay}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: ".6rem" }}>
            <h3 style={{ margin: 0 }}>💳 Bayar: {paying.title}</h3>
            <b style={{ color: "var(--primary)", fontSize: "1.1rem" }}>RM {Number(paying.amount).toFixed(2)}</b>
          </div>

          {paying.pay_mode === "gform" && paying.gform_url && (
            <div style={{ background: "rgba(212,169,78,0.1)", border: "1px solid rgba(212,169,78,0.4)", borderRadius: 12, padding: ".75rem", marginBottom: ".75rem", textAlign: "center" }}>
              <div className="small" style={{ marginBottom: ".45rem" }}>
                Bayaran yuran ini dibuat melalui <b>Google Form</b>. Selepas mengisi borang, muat naik semula resit di bawah sebagai pengesahan dalam app.
              </div>
              <a
                href={paying.gform_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn wide"
                style={{ display: "inline-block", textDecoration: "none" }}
              >
                📝 Buka Google Form Pembayaran →
              </a>
            </div>
          )}

          {paying.pay_mode !== "gform" && (qrUrl || payInfo?.account_no) && (
            <div style={{ background: "rgba(212,169,78,0.08)", border: "1px solid rgba(212,169,78,0.35)", borderRadius: 12, padding: ".75rem", marginBottom: ".75rem", textAlign: "center" }}>
              {qrUrl && (
                <img src={qrUrl} alt="QR Persatuan" style={{ maxWidth: 210, width: "100%", borderRadius: 10, background: "#fff", padding: 6, marginBottom: ".45rem" }} />
              )}
              {payInfo?.bank && <div className="small"><b>{payInfo.bank}</b> · {payInfo.account_name}</div>}
              {payInfo?.account_no && (
                <div className="small" style={{ marginTop: ".15rem" }}>
                  No. Akaun: <b>{payInfo.account_no}</b>{" "}
                  <button type="button" className="link" onClick={() => { navigator.clipboard?.writeText(payInfo.account_no); toast("No. akaun disalin"); }}>Salin</button>
                </div>
              )}
              {payInfo?.note && <div className="small muted" style={{ marginTop: ".2rem" }}>{payInfo.note}</div>}
            </div>
          )}

          <label className="small">
            Kaedah Bayaran
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="QR DuitNow">QR DuitNow</option>
              <option value="Online Transfer">Online Transfer / Bank</option>
              <option value="Tunai">Tunai (kepada Bendahari)</option>
            </select>
          </label>
          <label className="small">
            Catatan / Rujukan Transaksi (pilihan)
            <input placeholder="cth: Transfer Maybank 30/11" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <label className="small">
            Muat Naik Resit / Bukti Bayaran (JPG/PNG/PDF)
            <input type="file" accept="image/*,.pdf" required={method !== "Tunai"} onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          <div className="actions" style={{ marginTop: ".8rem" }}>
            <button className="btn" disabled={busy}>{busy ? "Menghantar…" : "Hantar Bukti Bayaran"}</button>
            <button type="button" className="btn ghost" onClick={() => setPaying(null)}>Batal</button>
          </div>
        </form>
      )}

      {/* Maklumat Akaun & QR Persatuan */}
      {(qrUrl || payInfo?.account_no || payInfo?.bank) && (
        <div className="card" style={{ padding: ".85rem 1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".5rem" }}>
            <div>
              <b>🏦 Akaun &amp; QR Bayaran Persatuan</b>
              {payInfo?.bank && <div className="small muted">{payInfo.bank}{payInfo.account_no ? ` · ${payInfo.account_no}` : ""}</div>}
            </div>
            <button type="button" className="btn ghost small" onClick={() => setShowQr((v) => !v)}>
              {showQr ? "Tutup QR" : "Lihat QR & Akaun"}
            </button>
          </div>
          {showQr && (
            <div style={{ marginTop: ".75rem", paddingTop: ".75rem", borderTop: "1px solid var(--line)", textAlign: "center" }}>
              {qrUrl && (
                <img src={qrUrl} alt="QR Persatuan" style={{ maxWidth: 230, width: "100%", borderRadius: 12, background: "#fff", padding: 8, border: "1px solid var(--line)", marginBottom: ".5rem" }} />
              )}
              {payInfo?.account_name && <div className="small"><b>{payInfo.account_name}</b></div>}
              {payInfo?.bank && payInfo?.account_no && (
                <div className="small">
                  {payInfo.bank} · <b>{payInfo.account_no}</b>{" "}
                  <button type="button" className="link" onClick={() => { navigator.clipboard?.writeText(payInfo.account_no); toast("No. akaun disalin"); }}>Salin</button>
                </div>
              )}
              {payInfo?.note && <p className="small muted" style={{ margin: ".35rem 0 0" }}>{payInfo.note}</p>}
            </div>
          )}
        </div>
      )}

      {/* Senarai Sesi (Accordion) */}
      <div className="fin-sec-head">
        <span>Sejarah &amp; Pecahan Sesi</span>
        <span className="small muted">{sessions.length} sesi</span>
      </div>

      {sessions.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "2rem 1rem" }}>
          <div style={{ fontSize: "2rem", marginBottom: ".4rem" }}>✨</div>
          <b>Tiada rekod yuran atau caj buat masa ini.</b>
          <p className="small muted" style={{ margin: ".3rem 0 0" }}>Segala yuran keahlian atau caj persatuan yang dikenakan akan dipaparkan di sini.</p>
        </div>
      ) : (
        sessions.map((s) => {
          const isOpen = !!openSess[s.session];
          return (
            <div key={s.session} className={`fin-acc ${isOpen ? "open" : ""}`}>
              <button
                type="button"
                className="fin-acc-head"
                onClick={() => setOpenSess((prev) => ({ ...prev, [s.session]: !prev[s.session] }))}
              >
                <div className="fin-acc-left">
                  <b>Sesi {s.session}</b>
                  <span className="small muted">{s.items.length} item · Dibayar RM {Number(s.paid).toFixed(2)}</span>
                </div>
                <div className="fin-acc-right">
                  {s.outstanding > 0 ? (
                    <span className="fin-due-amt">RM {Number(s.outstanding).toFixed(2)}</span>
                  ) : (
                    <span className="badge ok">Selesai</span>
                  )}
                  <span className="fin-chev">{isOpen ? "▲" : "▼"}</span>
                </div>
              </button>

              {isOpen && (
                <div className="fin-acc-body">
                  {s.items.map((it) => {
                    const meta = STATUS_META[it.status] || STATUS_META.unpaid;
                    const canPay = it.status === "unpaid" || it.status === "rejected";
                    return (
                      <div key={it.id} className="fin-item">
                        <div className="fin-item-main">
                          <div className="fin-item-title">
                            <b>{it.title}</b>
                            <span className={`badge ${meta.cls}`}>{meta.icon} {meta.label}</span>
                          </div>
                          <div className="fin-item-sub small muted">
                            {it.payment_method && <span>{it.payment_method}</span>}
                            {it.paid_at && <span> · {fmtDate(it.paid_at.slice(0, 10))}</span>}
                            {it.payment_note && <span> · {it.payment_note}</span>}
                          </div>
                          {it.status === "rejected" && it.reject_reason && (
                            <div className="fin-reject-msg">
                              Sebab ditolak: {it.reject_reason}
                            </div>
                          )}
                        </div>
                        <div className="fin-item-right">
                          <b className="fin-item-amt">RM {Number(it.amount).toFixed(2)}</b>
                          <div className="fin-item-btns">
                            {it.receipt_file && (
                              <button type="button" className="btn ghost small" onClick={() => viewReceipt(it.id)}>
                                📄 Resit
                              </button>
                            )}
                            {canPay && it.pay_mode === "gform" && it.gform_url && (
                              <a
                                href={it.gform_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn ghost small"
                                style={{ textDecoration: "none" }}
                              >
                                📝 Link GForm
                              </a>
                            )}
                            {canPay && (
                              <button
                                type="button"
                                className="btn small"
                                onClick={() => {
                                  setPaying(it);
                                  window.scrollTo({ top: 0, behavior: "smooth" });
                                }}
                              >
                                {it.status === "rejected" ? "Muat Naik Semula" : it.pay_mode === "gform" ? "Hantar Resit" : "Bayar"}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
