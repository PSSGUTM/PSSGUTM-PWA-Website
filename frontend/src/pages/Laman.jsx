import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, fmtDate } from "../api.js";
import { imgUrl } from "../formapi.js";
import { useToast } from "../components/Toast.jsx";

const fail = (e) => alert(e.message);

// Senarai + butiran pengumuman atau kebajikan
export function NoticeList({ kind }) {
  const [rows, setRows] = useState(null);
  const [title, setTitle] = useState("");
  useEffect(() => {
    api.get(`/laman/notices?kind=${kind}`).then(setRows).catch(() => setRows([]));
    api.get("/laman/home").then((h) => setTitle(h.titles?.[kind] || "")).catch(() => {});
  }, [kind]);
  if (!rows) return <p className="muted">Memuatkan…</p>;
  const head = title ? <h2 style={{ margin: ".2rem 0 .6rem" }}>{title}</h2> : null;
  if (rows.length === 0) return <>{head}<p className="muted">Belum ada kandungan.</p></>;
  return <>{head}{rows.map((a) => (
    <Link to={`/${kind}/${a.id}`} className="fr-news" key={a.id}>
      <div className="fr-news-img" style={a.image ? { backgroundImage: `url(${imgUrl(a.image)})` } : null}>{!a.image && <small>PSSGUTM</small>}</div>
      <div><b>{a.title}</b><small>{fmtDate(a.date)}</small><span className="muted small">{a.body}</span></div>
    </Link>
  ))}</>;
}

export function NoticeDetail({ kind }) {
  const { id } = useParams();
  const [n, setN] = useState(undefined);
  useEffect(() => { api.get(`/laman/notices?kind=${kind}`).then((r) => setN(r.find((x) => String(x.id) === id) || null)).catch(() => setN(null)); }, [kind, id]);
  if (n === undefined) return <p className="muted">Memuatkan…</p>;
  if (n === null) return <p className="muted">Tidak ditemui.</p>;
  return (
    <article className="card">
      {n.image && <img className="fr-hero" src={imgUrl(n.image)} alt="" />}
      <h2>{n.title}</h2>
      <p className="small muted">{fmtDate(n.date)}</p>
      <p style={{ whiteSpace: "pre-wrap" }}>{n.body}</p>
      {n.link && <p><a href={n.link} target="_blank" rel="noreferrer">Buka pautan</a></p>}
    </article>
  );
}

const waLink = (phone, text) => {
  const clean = (phone || "").replace(/\D/g, "").replace(/^6/, "");
  return clean ? `https://wa.me/6${clean}?text=${encodeURIComponent(text)}` : "";
};

// Panduan, Hubungi, Sokongan: teks yang admin edit + tindakan pantas yang berfungsi
export function TextPage({ pageKey }) {
  const toast = useToast();
  const [p, setP] = useState(null);
  const [contacts, setContacts] = useState({ bkk: "", bit: "", bku: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/laman/page/${pageKey}`).then(setP).catch(() => setP({ body: "" }));
    if (pageKey === "hubungi" || pageKey === "sokongan") {
      Promise.all([
        api.get("/contacts").catch(() => null),
        api.get("/persatuan/inventory/list").catch(() => null),
        api.get("/persatuan/bku/merchandise").catch(() => null),
      ]).then(([c, inv, bku]) => {
        setContacts({
          bkk: c?.duty?.phone || c?.admin_phone || "",
          bit: inv?.bit_phone || "",
          bku: bku?.default_phone || "",
        });
      });
    }
  }, [pageKey]);

  const sendSupport = (e) => {
    e.preventDefault();
    setBusy(true);
    api.post("/laman/feedback", { message: `[Sokongan Teknikal] ${msg}` })
      .then(() => { setMsg(""); toast("Aduan / sokongan telah dihantar kepada pentadbir ✅"); })
      .catch(fail)
      .finally(() => setBusy(false));
  };

  if (!p) return <p className="muted">Memuatkan…</p>;
  return (
    <div>
      {p.body && (
        <div className="card">
          <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{p.body}</p>
        </div>
      )}

      {pageKey === "hubungi" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>📞 Hubungi Pantas</h3>
          <div className="fr-links" style={{ marginTop: ".4rem" }}>
            {contacts.bkk && (
              <a href={waLink(contacts.bkk, "Salam BKK PSSGUTM, saya ingin bertanya mengenai pengangkutan.")} target="_blank" rel="noreferrer">
                <span>🚗 WhatsApp BKK (Pengangkutan) · {contacts.bkk}</span><i>›</i>
              </a>
            )}
            {contacts.bit && (
              <a href={waLink(contacts.bit, "Salam BIT PSSGUTM, saya ada pertanyaan / urusan logistik.")} target="_blank" rel="noreferrer">
                <span>📦 WhatsApp BIT (Logistik &amp; Teknikal) · {contacts.bit}</span><i>›</i>
              </a>
            )}
            {contacts.bku && (
              <a href={waLink(contacts.bku, "Salam BKU PSSGUTM, saya ingin bertanya mengenai merchandise.")} target="_blank" rel="noreferrer">
                <span>🥋 WhatsApp BKU (Merchandise) · {contacts.bku}</span><i>›</i>
              </a>
            )}
            <Link to="/mt-biro"><span>👥 Senarai MT, Biro &amp; Satria</span><i>›</i></Link>
            <Link to="/maklum-balas"><span>💬 Hantar Maklum Balas dalam App</span><i>›</i></Link>
          </div>
        </div>
      )}

      {pageKey === "sokongan" && (
        <>
          <form className="card" onSubmit={sendSupport}>
            <h3 style={{ marginTop: 0 }}>🛠️ Hantar Aduan / Bantuan Teknikal</h3>
            <p className="small muted">Hadapi ralat, masalah login, atau pepijat app? Tulis di bawah untuk tindakan pentadbir / BIT.</p>
            <textarea rows={4} required minLength={3} maxLength={1500} placeholder="Terangkan masalah anda (cth: skrin, halaman, tarikh)…" value={msg} onChange={(e) => setMsg(e.target.value)} />
            <button className="btn wide" disabled={busy}>{busy ? "Menghantar…" : "Hantar ke Pentadbir"}</button>
          </form>
          <div className="card fr-links">
            <Link to="/panduan"><span>📖 Baca Panduan Penggunaan App</span><i>›</i></Link>
            {contacts.bit && (
              <a href={waLink(contacts.bit, "Salam BIT PSSGUTM, saya perlukan bantuan teknikal untuk app.")} target="_blank" rel="noreferrer">
                <span>💬 WhatsApp Teknikal / BIT · {contacts.bit}</span><i>›</i>
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function MaklumBalas() {
  const toast = useToast();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const send = (e) => {
    e.preventDefault();
    setBusy(true);
    api.post("/laman/feedback", { message: msg }).then(() => { setMsg(""); toast("Maklum balas dihantar. Terima kasih."); }).catch(fail).finally(() => setBusy(false));
  };
  return (
    <form className="card" onSubmit={send}>
      <p className="small muted">Cadangan, aduan atau masalah app. Pentadbir akan membacanya.</p>
      <textarea rows={6} required minLength={3} maxLength={1500} placeholder="Tulis di sini…" value={msg} onChange={(e) => setMsg(e.target.value)} />
      <button className="btn wide" disabled={busy}>Hantar</button>
    </form>
  );
}

export function Simpanan() {
  const [rows, setRows] = useState(null);
  const [bitPhone, setBitPhone] = useState("0192278390");
  const [canManage, setCan] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  useEffect(() => {
    api.get("/persatuan/inventory/list").then((res) => {
      if (Array.isArray(res)) {
        setRows(res);
      } else {
        setRows(res.items || []);
        if (res.bit_phone) setBitPhone(res.bit_phone);
      }
    }).catch(() => setRows([]));
    api.get("/persatuan/me").then((m) => setCan(!!(m.perms.inventory || m.perms.admin))).catch(() => {});
  }, []);
  if (!rows) return <p className="muted">Memuatkan…</p>;
  const cleanBitPhone = (bitPhone || "0192278390").replace(/\D/g, "").replace(/^6/, "");
  const cats = ["Semua", ...Array.from(new Set(rows.map((x) => x.category).filter(Boolean)))];
  const kw = q.trim().toLowerCase();
  const filtered = rows.filter((i) => {
    if (cat && cat !== "Semua" && i.category !== cat) return false;
    if (!kw) return true;
    return [i.name, i.category, i.note].some((v) => (v || "").toLowerCase().includes(kw));
  });
  return (
    <div>
      <div className="card" style={{ background: "rgba(212,169,78,0.08)", border: "1px solid rgba(212,169,78,0.3)", marginBottom: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: ".6rem" }}>
          <div>
            <b style={{ color: "var(--primary)" }}>📞 Hubungi BIT / Logistik untuk Pinjam Barang</b><br />
            <span className="small muted">Untuk urusan pinjaman barang persatuan, sila hubungi wakil BIT: <b>{bitPhone}</b></span>
          </div>
          <a
            className="btn small"
            href={`https://wa.me/6${cleanBitPhone}?text=${encodeURIComponent("Salam BIT PSSGUTM, saya ingin meminjam barang persatuan.")}`}
            target="_blank"
            rel="noreferrer"
            style={{ textDecoration: "none" }}
          >
            💬 WhatsApp BIT
          </a>
        </div>
      </div>

      <div className="note small" style={{ marginBottom: ".75rem" }}>
        Senarai alatan dan stok simpanan persatuan.{canManage && <> <Link to="/persatuan">Urus inventori</Link></>}
      </div>

      <div style={{ marginBottom: ".75rem" }}>
        <input
          type="search"
          placeholder="🔍 Cari nama barang, kategori atau catatan..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {cats.length > 1 && (
          <div style={{ display: "flex", gap: ".4rem", flexWrap: "wrap", marginTop: ".5rem" }}>
            {cats.map((c) => {
              const active = (cat || "Semua") === c;
              return (
                <button
                  key={c}
                  type="button"
                  className={`chip ${active ? "on" : ""}`}
                  style={{ cursor: "pointer", border: active ? "1px solid var(--accent)" : "1px solid var(--line)", background: active ? "rgba(212,169,78,0.2)" : "transparent", color: "inherit" }}
                  onClick={() => setCat(c === "Semua" ? "" : c)}
                >
                  {c}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {filtered.length === 0 && <p className="muted">{rows.length === 0 ? "Belum ada barang didaftarkan." : "Tiada barang sepadan dengan carian."}</p>}
      {filtered.map((i) => (
        <div className="card" key={i.id} style={{ display: "flex", gap: ".8rem", alignItems: "center" }}>
          {i.image ? (
            <img src={imgUrl(i.image)} alt={i.name} style={{ width: 60, height: 60, borderRadius: 10, objectFit: "cover", flexShrink: 0, border: "1px solid var(--line)" }} />
          ) : (
            <div style={{ width: 60, height: 60, borderRadius: 10, background: "rgba(212,169,78,0.1)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", flexShrink: 0 }}>📦</div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{i.name}</b> {i.category && <span className="chip">{i.category}</span>}<br />
            <span className="small muted">Ada {i.available} daripada {i.total}{i.note ? ` · ${i.note}` : ""}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MerchandiseBKU() {
  const [data, setData] = useState(null);
  const [category, setCategory] = useState("");
  const [openGroup, setOpenGroup] = useState(null);
  useEffect(() => {
    api.get("/persatuan/bku/merchandise").then(setData).catch(() => setData({ items: [], covers: {}, can_manage: false, default_phone: "0192278390" }));
  }, []);

  if (!data) return <p className="muted">Memuatkan katalog merchandise…</p>;
  const items = data.items || [];
  const covers = data.covers || {};
  const categories = ["Semua", ...Array.from(new Set(items.map((x) => x.category).filter(Boolean)))];
  const byMain = category && category !== "Semua" ? items.filter((x) => x.category === category) : items;

  // Himpunkan produk dengan nama yang sama sebagai satu kad pemuka (showroom design di dalam)
  const groupMap = new Map();
  byMain.forEach((it) => {
    const key = (it.name || "").trim().toLowerCase();
    if (!groupMap.has(key)) groupMap.set(key, { key, name: it.name, category: it.category, variants: [] });
    groupMap.get(key).variants.push(it);
  });
  const groups = Array.from(groupMap.values());

  if (openGroup) {
    const cover = covers[openGroup.key] || "";
    return (
      <div>
        <div className="card" style={{ borderColor: "var(--accent)", marginBottom: "1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".6rem", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: ".75rem" }}>
              {cover && (
                <img src={imgUrl(cover)} alt={openGroup.name} style={{ width: 52, height: 52, borderRadius: 10, objectFit: "cover", border: "1px solid var(--line)" }} />
              )}
              <div>
                <h3 style={{ margin: 0, color: "var(--primary)" }}>{openGroup.name}</h3>
                <span className="small muted">
                  {openGroup.category ? `${openGroup.category} · ` : ""}{openGroup.variants.length} pilihan design / variasi
                </span>
              </div>
            </div>
            <button type="button" className="btn ghost small" onClick={() => setOpenGroup(null)}>← Semua Produk</button>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "1rem" }}>
          {openGroup.variants.map((v, idx) => {
            const phone = (v.contact_phone || data.default_phone || "0192278390").replace(/\D/g, "").replace(/^6/, "");
            const waUrl = `https://wa.me/6${phone}?text=${encodeURIComponent(`Salam BKU PSSGUTM, saya berminat untuk membeli: ${v.name}${v.sub_category ? ` (${v.sub_category})` : ""} (RM${Number(v.price || 0).toFixed(2)}). Adakah stok masih ada?`)}`;
            return (
              <div className="card" key={v.id} style={{ display: "flex", flexDirection: "column", height: "100%", margin: 0 }}>
                {v.image ? (
                  <img src={imgUrl(v.image)} alt={v.sub_category || v.name} style={{ width: "100%", height: 190, objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)", marginBottom: ".75rem" }} />
                ) : (
                  <div style={{ width: "100%", height: 150, borderRadius: 10, background: "rgba(255,255,255,0.03)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "2.5rem", marginBottom: ".75rem" }}>
                    🥋
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: ".5rem" }}>
                    <b style={{ fontSize: "1.02rem" }}>{v.sub_category || `${v.name} #${idx + 1}`}</b>
                    <b style={{ color: "var(--primary)", fontSize: "1.08rem" }}>RM{Number(v.price || 0).toFixed(2)}</b>
                  </div>
                  <div className="small muted" style={{ marginTop: ".3rem" }}>
                    Baki stok: <b>{v.stock > 0 ? `${v.stock} unit` : <span style={{ color: "#e74c3c" }}>Habis</span>}</b>
                  </div>
                  {v.description && <p className="small muted" style={{ whiteSpace: "pre-wrap", margin: ".5rem 0 0" }}>{v.description}</p>}
                </div>
                <div style={{ marginTop: ".9rem" }}>
                  <a className="btn wide" href={waUrl} target="_blank" rel="noreferrer" style={{ textAlign: "center", textDecoration: "none" }}>
                    💬 Tempah via WhatsApp
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="card" style={{ background: "rgba(212,169,78,0.08)", border: "1px solid rgba(212,169,78,0.3)", marginBottom: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: ".6rem" }}>
          <div>
            <h3 style={{ margin: 0, color: "var(--primary)" }}>🛒 Merchandise &amp; Jual Beli BKU</h3>
            <span className="small muted">Tekan mana-mana produk untuk masuk ke showroom design &amp; buat tempahan.</span>
          </div>
          {data.can_manage && (
            <Link to="/persatuan" className="btn ghost small">⚙️ Urus Produk (BKU)</Link>
          )}
        </div>
      </div>

      {categories.length > 2 && (
        <div className="seg" style={{ marginBottom: "1rem", flexWrap: "wrap" }}>
          {categories.map((c) => (
            <button key={c} className={(!category && c === "Semua") || category === c ? "on" : ""} onClick={() => setCategory(c === "Semua" ? "" : c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      {groups.length === 0 && <p className="muted">Belum ada produk merchandise didaftarkan.</p>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "1rem" }}>
        {groups.map((g) => {
          const cover = covers[g.key] || g.variants.find((v) => v.image)?.image || "";
          const prices = g.variants.map((v) => Number(v.price || 0));
          const minP = Math.min(...prices), maxP = Math.max(...prices);
          const priceTxt = minP === maxP ? `RM${minP.toFixed(2)}` : `RM${minP.toFixed(2)} – RM${maxP.toFixed(2)}`;
          const totalStock = g.variants.reduce((acc, v) => acc + Number(v.stock || 0), 0);
          const designs = g.variants.map((v) => v.sub_category).filter(Boolean);
          return (
            <div
              className="card"
              key={g.key}
              onClick={() => setOpenGroup(g)}
              style={{ display: "flex", flexDirection: "column", height: "100%", margin: 0, cursor: "pointer" }}
            >
              {cover ? (
                <img src={imgUrl(cover)} alt={g.name} style={{ width: "100%", height: 180, objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)", marginBottom: ".8rem" }} />
              ) : (
                <div style={{ width: "100%", height: 140, borderRadius: 10, background: "rgba(255,255,255,0.03)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "2.5rem", marginBottom: ".8rem" }}>
                  🥋
                </div>
              )}
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: ".5rem" }}>
                  <b style={{ fontSize: "1.05rem" }}>{g.name}</b>
                  <b style={{ color: "var(--primary)", fontSize: "1.05rem", whiteSpace: "nowrap" }}>{priceTxt}</b>
                </div>
                <div style={{ display: "flex", gap: ".3rem", flexWrap: "wrap", marginTop: ".35rem" }}>
                  {g.category && <span className="chip">{g.category}</span>}
                  {g.variants.length > 1 && <span className="chip" style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>{g.variants.length} design</span>}
                  {g.variants.length === 1 && designs[0] && <span className="chip">{designs[0]}</span>}
                </div>
                <div className="small muted" style={{ marginTop: ".5rem" }}>
                  Stok: <b>{totalStock > 0 ? `${totalStock} unit` : <span style={{ color: "#e74c3c" }}>Habis</span>}</b>
                </div>
              </div>
              <div style={{ marginTop: ".85rem" }}>
                <button type="button" className="btn wide">
                  {g.variants.length > 1 ? `Buka Showroom (${g.variants.length} Design) →` : "Lihat Butiran & Tempah →"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
