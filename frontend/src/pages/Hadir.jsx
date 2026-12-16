import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, fmtDate } from "../api.js";
import { useToast } from "../components/Toast.jsx";

// Halaman yang dibuka apabila ahli mengimbas QR kehadiran
export default function Hadir() {
  const { token } = useParams();
  const toast = useToast();
  const [info, setInfo] = useState(null);
  const [state, setState] = useState("");   // "" | ok | already
  const [err, setErr] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [fbSent, setFbSent] = useState(false);
  const [fbBusy, setFbBusy] = useState(false);

  useEffect(() => {
    api.get(`/persatuan/hadir/${token}`).then((d) => {
      setInfo(d);
      if (d.already) setState("already");
      if (d.my_feedback) {
        setRating(d.my_feedback.rating);
        setComment(d.my_feedback.comment || "");
        setFbSent(true);
      }
    }).catch((e) => setErr(e.message));
  }, [token]);

  const mark = () => api.post(`/persatuan/hadir/${token}`).then((r) => setState(r.already ? "already" : "ok")).catch((e) => setErr(e.message));

  const sendFeedback = async (e) => {
    e.preventDefault();
    setFbBusy(true);
    try {
      await api.post(`/persatuan/hadir/${token}/feedback`, { rating, comment });
      setFbSent(true);
      toast("Terima kasih atas maklum balas latihan anda ✅");
    } catch (e2) {
      toast(e2.message || "Gagal menghantar maklum balas");
    } finally {
      setFbBusy(false);
    }
  };

  return (
    <div>
      <div className="card" style={{ textAlign: "center" }}>
        <h2>Kehadiran</h2>
        {info && <p><b>{info.title}</b><br /><span className="muted small">{fmtDate(info.date)}</span></p>}
        {err && <p className="error">{err}</p>}
        {state === "ok" && <p><b>✅ Kehadiran anda direkodkan.</b></p>}
        {state === "already" && <p><b>Anda sudah direkodkan.</b></p>}
        {info && !state && !err && (info.open
          ? <button className="btn wide" onClick={mark}>Saya hadir</button>
          : <p className="error">Kehadiran ini sudah ditutup.</p>)}
        <p><Link to="/">Kembali</Link></p>
      </div>

      {(state === "ok" || state === "already") && (
        <>
          {info?.feedback_url && (
            <div className="card" style={{ borderColor: "rgba(212,169,78,0.45)", background: "rgba(212,169,78,0.08)", textAlign: "center" }}>
              <h3 style={{ marginTop: 0, color: "var(--accent, #d4a94e)" }}>📝 Maklum Balas Lanjutan (Pilihan)</h3>
              <p className="small">
                Terima kasih kerana hadir! Anda digalakkan mengisi borang maklum balas Google Form di bawah (pilihan):
              </p>
              <a
                href={info.feedback_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn wide"
                style={{ display: "inline-block", textDecoration: "none", marginTop: ".3rem" }}
              >
                📋 Isi Google Form Maklum Balas →
              </a>
            </div>
          )}

          <form className="card" onSubmit={sendFeedback}>
          <h3 style={{ marginTop: 0 }}>⭐ Penilaian Ringkas Latihan (Pilihan)</h3>
          <p className="small muted">Kongsi penilaian atau cadangan ringkas anda dalam app jika sudi (pilihan).</p>
          <div style={{ display: "flex", gap: ".4rem", justifyContent: "center", margin: ".5rem 0 .75rem" }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                type="button"
                key={n}
                onClick={() => { setRating(n); setFbSent(false); }}
                style={{
                  fontSize: "1.4rem",
                  padding: ".35rem .55rem",
                  borderRadius: 10,
                  border: rating >= n ? "1.5px solid var(--accent, #d4a94e)" : "1px solid var(--line)",
                  background: rating >= n ? "rgba(212,169,78,0.18)" : "transparent",
                  cursor: "pointer",
                }}
                aria-label={`${n} bintang`}
              >
                {rating >= n ? "⭐" : "☆"}
              </button>
            ))}
          </div>
          <label className="small">
            Komen / Cadangan (pilihan)
            <textarea
              rows={3}
              maxLength={500}
              placeholder="cth: Latihan sangat bagus, perlu tambah masa regangan..."
              value={comment}
              onChange={(e) => { setComment(e.target.value); setFbSent(false); }}
            />
          </label>
          <div className="actions" style={{ marginTop: ".6rem" }}>
            <button className="btn" disabled={fbBusy}>
              {fbBusy ? "Menghantar…" : fbSent ? "Kemas Kini Maklum Balas" : "Hantar Maklum Balas"}
            </button>
          </div>
          {fbSent && <p className="small okmsg" style={{ marginTop: ".4rem" }}>✓ Maklum balas anda telah direkodkan.</p>}
        </form>
        </>
      )}
    </div>
  );
}
