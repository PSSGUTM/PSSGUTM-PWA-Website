import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, auth, fmtDate } from "../api.js";
import { DESTS, FavPicker, loadFav } from "../components/FrontShell.jsx";
import { imgUrl } from "../formapi.js";

const GRID = ["simpanan", "aktivitiluar", "merchandise", "notifikasi", "direktori", "alumni", "mtbiro", "bengkung", "panduan", "hubungi", "maklum", "sokongan"];

const loadCache = (k, fallback) => {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};
const saveCache = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* abaikan */ }
};

export default function Beranda() {
  const [fav, setFav] = useState(loadFav());
  const [data, setData] = useState(() => loadCache("pssgutm_home", null));
  const [badges, setBadges] = useState(() => loadCache("pssgutm_badges", { notifikasi: 0, kewangan: 0, transport: 0, aktivitiluar: 0 }));
  const [profile, setProfile] = useState(auth.get()?.user);

  useEffect(() => {
    api.get("/profile").then((p) => {
      const cur = auth.get();
      if (cur) auth.set({ ...cur, user: { ...cur.user, ...p } });
      setProfile(p);
    }).catch(() => {});
  }, []);

  const isIncomplete = (u) => {
    if (!u || u.role === "admin") return false;
    const noPhone = !u.phone || u.phone.trim() === "" || u.phone === "0000000000";
    const noCollege = !u.college_id && !u.college_other;
    if (u.role === "driver") {
      return noPhone || noCollege;
    }
    const noBlock = u.college_id && (!u.block || u.block.trim() === "");
    return noPhone || noCollege || noBlock;
  };
  const incomplete = isIncomplete(profile);
  const incompleteMsg = (u) => {
    if (!u) return "";
    const noPhone = !u.phone || u.phone.trim() === "" || u.phone === "0000000000";
    const noCollege = !u.college_id && !u.college_other;
    const isDriver = u.role === "driver";
    const noBlock = !isDriver && u.college_id && (!u.block || u.block.trim() === "");
    const parts = [];
    if (noPhone) parts.push("nombor telefon");
    if (noCollege) parts.push("kolej");
    if (noBlock) parts.push("nombor bilik");
    return `Sila lengkapkan ${parts.join(", ")} untuk membuka akses perkhidmatan penuh.`;
  };

  useEffect(() => {
    const f = () => setFav(loadFav());
    window.addEventListener("pssgutm-fav", f);
    return () => window.removeEventListener("pssgutm-fav", f);
  }, []);
  useEffect(() => {
    api.get("/laman/home").then((h) => {
      setData(h);
      saveCache("pssgutm_home", h);
    }).catch(() => setData((prev) => prev || { announcements: [], welfare: [], events: [] }));
    Promise.all([
      api.get("/notifications").catch(() => []),
      api.get("/persatuan/my-charges").catch(() => null),
      api.get("/payments/summary").catch(() => null),
      api.get("/programs").catch(() => []),
    ]).then(([n, ch, pay, progs]) => {
      const notifCount = Array.isArray(n) ? n.filter((x) => !x.read || x.severity === "warning").length : 0;
      const feeCount = (ch?.sessions || []).reduce(
        (acc, s) => acc + (s.items || []).filter((it) => it.status === "unpaid" || it.status === "rejected").length,
        0
      );
      const transCount = Number(pay?.count || 0);
      const progCount = Array.isArray(progs) ? progs.filter((p) => p.status !== "cancelled").length : 0;
      const nextB = { notifikasi: notifCount, kewangan: feeCount, transport: transCount, aktivitiluar: progCount };
      setBadges(nextB);
      saveCache("pssgutm_badges", nextB);
    });
  }, []);
  const byKey = (k) => DESTS.find((d) => d.key === k);
  const renderDot = (k) => {
    const cnt = badges[k] || 0;
    return cnt > 0 ? <i className="fr-dot">{cnt > 9 ? "9+" : cnt}</i> : null;
  };
  const ann = data?.announcements || [];
  const wel = data?.welfare?.[0];
  const evs = data?.events || [];
  return (
    <div className="fr-home">
      {incomplete && (
        <div className="note" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(212, 169, 78, 0.15)", border: "1px solid var(--accent)", borderRadius: 12, padding: ".8rem 1rem", margin: "0 0 1rem", gap: "1rem" }}>
          <div>
            <b style={{ color: "var(--accent)" }}>⚠️ Profil Anda Belum Lengkap</b>
            <p className="small muted" style={{ margin: ".2rem 0 0" }}>{incompleteMsg(profile)}</p>
          </div>
          <Link to="/profil" className="btn small" style={{ flex: "none", margin: 0, padding: ".4rem .8rem" }}>Lengkapkan</Link>
        </div>
      )}

      <div className="fr-quick">
        {fav.map((k) => { const d = byKey(k); return <Link to={d.to} key={k}><span><d.Icon />{renderDot(k)}</span><small>{d.label}</small></Link>; })}
      </div>

      <section>
        <div className="fr-sec-head">
          <div><h2>Pengumuman</h2><p className="small muted">Maklumat terkini daripada pengurusan</p></div>
          <Link className="btn ghost" to="/pengumuman">Lihat semua</Link>
        </div>
        {data && ann.length === 0 && <p className="muted small">Belum ada pengumuman.</p>}
        {ann.map((a) => (
          <Link to={`/pengumuman/${a.id}`} className="fr-news" key={a.id}>
            <div className="fr-news-img" style={a.image ? { backgroundImage: `url(${imgUrl(a.image)})` } : null}>{!a.image && <small>PSSGUTM</small>}</div>
            <div><b>{a.title}</b><small>{fmtDate(a.date)}</small></div>
          </Link>
        ))}
      </section>

      <div className="fr-grid">
        {GRID.map((k) => { const d = byKey(k); return (
          <Link to={d.to} key={k}><span><d.Icon />{renderDot(k)}</span><small>{d.label}</small></Link>
        ); })}
      </div>

      <section>
        <div className="fr-sec-head">
          <div><h2>{data?.titles?.kebajikan || "News"}</h2><p className="small muted">Terkini</p></div>
          <Link className="btn ghost" to="/news">Lihat semua</Link>
        </div>
        {wel ? (
          <Link to={`/news/${wel.id}`} className="fr-banner" style={wel.image ? { backgroundImage: `linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.35)),url(${imgUrl(wel.image)})` } : null}>
            <b>{wel.title}</b>
          </Link>
        ) : <div className="fr-banner empty">{data ? "Belum ada kandungan." : ""}</div>}
      </section>

      <section>
        <div className="fr-sec-head">
          <div><h2>{data?.titles?.event || "Event"}</h2><p className="small muted">Acara &amp; program persatuan</p></div>
          <Link className="btn ghost" to="/event">Lihat semua</Link>
        </div>
        {data && evs.length === 0 && <p className="muted small">Belum ada event.</p>}
        {evs.map((ev) => (
          <Link to={`/event/${ev.id}`} className="fr-news" key={ev.id}>
            <div className="fr-news-img" style={ev.image ? { backgroundImage: `url(${imgUrl(ev.image)})` } : null}>{!ev.image && <small>EVENT</small>}</div>
            <div><b>{ev.title}</b><small>{fmtDate(ev.date)}</small></div>
          </Link>
        ))}
      </section>
    </div>
  );
}
