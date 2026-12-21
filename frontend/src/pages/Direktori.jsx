import { useEffect, useState, useRef } from "react";
import { api, auth } from "../api.js";
import { imgUrl } from "../formapi.js";
import ImageModal from "../components/ImageModal.jsx";
import BeltBar from "../components/BeltBar.jsx";

const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// Direktori ahli (SG) atau alumni (SSG): nama, sesi, kolej dan jawatan sahaja
export function Direktori({ kind }) {
  const [q, setQ] = useState("");
  const [ses, setSes] = useState("");
  const [res, setRes] = useState(null);
  const [zoom, setZoom] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => api.get(`/persatuan/directory?kind=${kind}&q=${encodeURIComponent(q)}&session=${ses}`).then(setRes).catch(() => setRes({ items: [], sessions: [], total: 0 })), 250);
    return () => clearTimeout(t);
  }, [kind, q, ses]);
  return (
    <div>
      <input className="fr-search" placeholder="Cari nama" value={q} onChange={(e) => setQ(e.target.value)} />
      {res && res.sessions.length > 0 && (
        <div className="fr-chips">
          <button className={!ses ? "on" : ""} onClick={() => setSes("")}>Semua</button>
          {res.sessions.slice(0, 14).map((s) => <button key={s} className={ses === s ? "on" : ""} onClick={() => setSes(s)}>{s}</button>)}
        </div>
      )}
      {res && <p className="small muted">{res.total} {kind === "SSG" ? "alumni" : "ahli"} · disusun A hingga Z</p>}
      {!res && <p className="muted">Memuatkan…</p>}
      {res?.items.map((p) => (
        <div className="fr-person" key={p.id}>
          {p.avatar ? (
            <img
              src={imgUrl(p.avatar)}
              className="fr-av"
              alt={p.name}
              onClick={() => setZoom({ src: imgUrl(p.avatar), name: p.name })}
              style={{ objectFit: "cover", cursor: "pointer" }}
            />
          ) : (
            <span className="fr-av">{initials(p.name)}</span>
          )}
          <div>
            <b>{p.name}</b>
            <small>Sesi {p.intake}{p.college ? ` · ${p.college}` : ""}</small>
            {p.posts?.length > 0 && <small className="fr-posts">{p.posts.join(", ")}</small>}
          </div>
          <div style={{ display: "flex", gap: ".3rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
            <em className="fr-tag" style={p.active === false ? { opacity: 0.72 } : undefined}>
              {p.active === false ? "Ahli Bersekutu" : "Ahli Aktif"}
            </em>
            {(p.satria_labels || []).map((lbl) => (
              <em key={lbl} className="fr-tag" style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>⚔️ {lbl}</em>
            ))}
            {p.is_coach && <em className="fr-tag">Jurulatih</em>}
          </div>
        </div>
      ))}
      {zoom && <ImageModal src={zoom.src} title={zoom.name} onClose={() => setZoom(null)} />}
    </div>
  );
}

export function MTBiro() {
  const [ses, setSes] = useState("");
  const [d, setD] = useState(null);
  const [chart, setChart] = useState("");
  const [zoomChart, setZoomChart] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const [isAdmin, setIsAdmin] = useState(auth.get()?.user?.role === "admin");

  useEffect(() => {
    api.get("/persatuan/me").then((m) => {
      if (m?.perms?.admin) setIsAdmin(true);
    }).catch(() => {});
  }, []);

  const loadChart = () => api.get("/persatuan/org-chart").then((r) => setChart(r.image || "")).catch(() => {});

  useEffect(() => {
    api.get(`/persatuan/structure?session=${ses}`).then(setD).catch(() => setD({ sessions: [], mt: [], biros: [] }));
    loadChart();
  }, [ses]);

  const onUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const r = await api.upload("/persatuan/org-chart", f);
      setChart(r.image || "");
    } catch (err) {
      alert("Gagal muat naik: " + err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onDeleteChart = async () => {
    if (!confirm("Padam gambar carta organisasi ini?")) return;
    try {
      await api.del("/persatuan/org-chart");
      setChart("");
    } catch (err) {
      alert("Gagal padam: " + err.message);
    }
  };

  if (!d) return <p className="muted">Memuatkan…</p>;
  return (
    <div>
      <div className="fr-chips">
        {d.sessions.map((s) => <button key={s} className={d.session === s ? "on" : ""} onClick={() => setSes(s)}>{s}</button>)}
      </div>

      {/* Carta Organisasi Infografik */}
      {chart && (
        <div className="card" style={{ padding: ".8rem", textAlign: "center", marginBottom: "1rem" }}>
          <h4 style={{ margin: "0 0 .5rem", color: "var(--accent)" }}>📊 Carta Organisasi Jawatankuasa</h4>
          <img
            src={imgUrl(chart)}
            alt="Carta Organisasi"
            onClick={() => setZoomChart(true)}
            style={{ maxWidth: "100%", maxHeight: 420, borderRadius: 10, objectFit: "contain", border: "1px solid var(--line)", cursor: "pointer" }}
          />
          <p className="small muted" style={{ margin: ".4rem 0 0" }}>Tekan gambar untuk zum &amp; lihat saiz penuh.</p>
          {zoomChart && <ImageModal src={imgUrl(chart)} title="Carta Organisasi Jawatankuasa" onClose={() => setZoomChart(false)} />}
          {isAdmin && (
            <div style={{ marginTop: ".6rem" }}>
              <button type="button" className="btn ghost danger small" onClick={onDeleteChart}>🗑️ Padam Carta</button>
            </div>
          )}
        </div>
      )}

      {isAdmin && !chart && (
        <div className="card" style={{ padding: ".8rem 1rem", marginBottom: "1rem", border: "1px dashed var(--accent)" }}>
          <b className="small">Carta Organisasi / Hierarki</b>
          <p className="small muted" style={{ margin: ".2rem 0 .5rem" }}>Muat naik gambar infografik carta jawatankuasa untuk dipaparkan kepada ahli.</p>
          <input type="file" accept="image/*" ref={fileRef} onChange={onUpload} style={{ display: "none" }} />
          <button type="button" className="btn small" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? "Memuat naik…" : "📤 Muat naik Gambar Carta Organisasi"}
          </button>
        </div>
      )}

      {d.sessions.length === 0 && <p className="muted">Belum ada data jawatan. Admin boleh import melalui lembaran Jawatan.</p>}
      {d.mt.length > 0 && (
        <div className="fr-mt">
          <h3>Majlis Tertinggi (MT)</h3>
          {d.mt.map((x) => (
            <div className="row small mt-row" key={x.title}>
              <span className="mt-role">{x.title}</span>
              <b className="mt-name">{x.names.join(", ")}</b>
            </div>
          ))}
        </div>
      )}
      {d.biros.length > 0 && <h3 style={{ margin: "1rem 0 .3rem" }}>Biro</h3>}
      {d.biros.map((b) => (
        <div className="card fr-biro-card" key={b.name}>
          <b style={{ color: "var(--accent)" }}>{b.name}</b>
          {b.posts.map((x) => (
            <div className="row small mt-row" key={x.title}>
              <span className="muted mt-role">{x.title}</span>
              <span className="mt-name">{x.names.join(", ")}</span>
            </div>
          ))}
        </div>
      ))}
      {d.satria?.length > 0 && (
        <div className="card fr-biro-card" style={{ marginTop: "1rem", borderColor: "rgba(212,169,78,0.45)" }}>
          <b style={{ color: "var(--accent)" }}>⚔️ Jawatankuasa Satria (Persembahan Silat)</b>
          {d.satria.map((x) => (
            <div className="row small mt-row" key={x.title}>
              <span className="muted mt-role">{x.title}</span>
              <span className="mt-name">{x.names.join(", ")}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BengkungList() {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    api.get("/persatuan/belts").then(setRows).catch(() => setRows([]));
  }, []);
  if (!rows) return <p className="muted">Memuatkan senarai bengkung…</p>;
  return (
    <div>
      <div className="card" style={{ borderColor: "rgba(212,169,78,0.35)", background: "rgba(212,169,78,0.08)" }}>
        <h3 style={{ margin: 0, color: "var(--primary)" }}>🥋 Peringkat Bengkung PSSGUTM</h3>
        <p className="small muted" style={{ margin: ".35rem 0 0" }}>
          Susunan peringkat bengkung silat yang boleh dicapai dalam persatuan (dari peringkat asas hingga tertinggi).
        </p>
      </div>
      {rows.length === 0 ? (
        <div className="card"><p className="small muted">Belum ada peringkat bengkung ditetapkan oleh pentadbir.</p></div>
      ) : (
        <div className="card">
          {rows.map((b, idx) => (
            <div key={b.id} style={{ padding: ".65rem 0", borderBottom: idx < rows.length - 1 ? "1px solid var(--line)" : "none" }}>
              <div className="row" style={{ marginBottom: ".35rem" }}>
                <b>{idx + 1}. {b.name}</b>
                {b.cular_count > 0 && <span className="chip">{b.cular_count} cular</span>}
              </div>
              <BeltBar name={b.name} color={b.color} cularCount={b.cular_count} cularColor={b.cular_color} height={20} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
