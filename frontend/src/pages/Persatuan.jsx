import { useEffect, useRef, useState } from "react";
import { api, fmtDate } from "../api.js";
import { useToast } from "../components/Toast.jsx";
import { sendForm, imgUrl } from "../formapi.js";
import BeltBar from "../components/BeltBar.jsx";

const fail = (e) => alert(e.message);
const GENDER = { male: "Lelaki", female: "Perempuan" };
const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

function useLoad(path, deps = []) {
  const [data, setData] = useState(null);
  const load = () => (path ? api.get(path).then(setData).catch(fail) : Promise.resolve());
  useEffect(() => { setData(null); load(); }, deps);
  return [data, load];
}

export default function Persatuan() {
  const [me, reload] = useLoad("/persatuan/me");
  const [tab, setTab] = useState(null);
  if (!me) return <p className="muted">Memuatkan…</p>;
  const p = me.perms;
  const tabs = [];
  if (p.admin || p.members) tabs.push(["ahli", "Ahli"], ["tamat", "Tamat"], ["import", "Import"], ["bengkung", "Bengkung"]);
  if (p.admin) tabs.push(["biro", "Biro"]);
  if (p.admin || p.laman) tabs.push(["laman", "Laman"]);
  if (p.attendance) tabs.push(["hadir", "Kehadiran"]);
  if (p.inventory) tabs.push(["inv", "Inventori"]);
  if (p.admin || p.merchandise) tabs.push(["bku", "Merchandise (BKU)"]);
  if (p.admin || p.finance) tabs.push(["kewangan", "Kewangan"]);
  if (tabs.length === 0) return <div className="note small">Bahagian ini untuk admin dan pemegang jawatan sahaja.</div>;
  const cur = tab && tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
  return (
    <div>
      {tabs.length > 1 && (
        <div className="subtabs">{tabs.map(([k, l]) => <button key={k} className={cur === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      )}
      {cur === "ahli" && <Ahli />}
      {cur === "tamat" && <Tamat />}
      {cur === "import" && <Import onDone={reload} />}
      {cur === "bengkung" && <Bengkung />}
      {cur === "biro" && <Biro />}
      {cur === "laman" && <Laman />}
      {cur === "hadir" && <Kehadiran />}
      {cur === "inv" && <Inventori />}
      {cur === "bku" && <MerchandiseBKUAdmin />}
      {cur === "kewangan" && <Kewangan />}
    </div>
  );
}

/* ---------- Ahli (admin) ---------- */
const EMPTY = { name: "", email: "", phone: "", gender: "male", intake: "", kind: "SG", study_end: "", study_level: "", college: "", block: "", is_coach: false, belt_id: "", belt_date: "", note: "", active: false };

function Ahli() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [res, setRes] = useState(null);
  const [belts] = useLoad("/persatuan/belts");
  const [edit, setEdit] = useState(null);
  const [reassign, setReassign] = useState(null);
  const load = () => api.get(`/persatuan/people?q=${encodeURIComponent(q)}&kind=${kind}&active=${activeFilter}`).then(setRes).catch(fail);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, kind, activeFilter]);
  const toggleActive = (p) => {
    api.put(`/persatuan/people/${p.id}/active`, { active: !p.active })
      .then(() => {
        toast(!p.active ? `${p.name} ditetapkan sebagai Ahli Aktif ✅` : `${p.name} ditetapkan sebagai Ahli Bersekutu`);
        load();
      })
      .catch(fail);
  };
  return (
    <div>
      <div className="card">
        <input placeholder="Cari nama, emel atau no. ahli" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="seg" style={{ marginTop: 8, flexWrap: "wrap" }}>
          {[["", "Semua"], ["SG", "Ahli (SG)"], ["SSG", "Alumni (SSG)"]].map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}
        </div>
        <div className="seg" style={{ marginTop: 6, flexWrap: "wrap" }}>
          {[["", "Semua Kategori"], ["true", "Ahli Aktif"], ["false", "Ahli Bersekutu"]].map(([k, l]) => <button key={k} className={activeFilter === k ? "on" : ""} onClick={() => setActiveFilter(k)}>{l}</button>)}
        </div>
        <p className="small muted">{res ? `${res.total} rekod, disusun A hingga Z` : "…"}</p>
        <button className="btn ghost" onClick={() => setEdit(edit && !edit.id ? null : { ...EMPTY })}>
          {edit && !edit.id ? "Tutup borang" : "+ Tambah ahli baharu"}
        </button>
      </div>
      {edit && !edit.id && (
        <PersonForm
          init={edit}
          belts={belts || []}
          onClose={() => setEdit(null)}
          onSaved={() => { setEdit(null); load(); toast("Disimpan"); }}
          onDeleted={() => { setEdit(null); load(); toast("Rekod dipadam"); }}
          onReassign={(p) => { setEdit(null); setReassign(p); }}
        />
      )}
      {res?.items.map((p) => (
        <div key={p.id}>
          <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: ".6rem" }}>
            <div style={{ flex: "1 1 200px", minWidth: 0, cursor: "pointer" }} onClick={() => setEdit({ ...EMPTY, ...p, belt_id: p.belt_id || "", study_end: p.study_end || "", belt_date: p.belt_date || "" })}>
              <b>{p.name}</b>{" "}
              <span className={`badge ${p.active ? "ok" : "warn"}`}>{p.active ? "Ahli Aktif" : "Ahli Bersekutu"}</span>{" "}
              {p.due && <span className="badge bad">Tamat pengajian</span>}<br />
              <span className="small muted">{p.member_no} · {p.kind === "SG" ? "Ahli" : "Alumni"} · {p.email}</span>
            </div>
            <div style={{ flexShrink: 0, display: "flex", gap: ".4rem", flexWrap: "wrap" }}>
              <button className="btn ghost small" onClick={() => toggleActive(p)}>
                {p.active ? "Set Bersekutu" : "Set Aktif"}
              </button>
              {p.kind === "SG" && p.email && !p.email.endsWith("@pssgutm.local") && (
                <button className="btn ghost small" onClick={() => setReassign(p)} title="Pindah akaun ke no ahli baharu">
                  🔄 Pindah No Ahli
                </button>
              )}
              <button className="btn ghost small" onClick={() => setEdit({ ...EMPTY, ...p, belt_id: p.belt_id || "", study_end: p.study_end || "", belt_date: p.belt_date || "" })}>
                Ubah
              </button>
            </div>
          </div>
          {edit && edit.id === p.id && (
            <PersonForm
              init={edit}
              belts={belts || []}
              onClose={() => setEdit(null)}
              onSaved={() => { setEdit(null); load(); toast("Disimpan"); }}
              onDeleted={() => { setEdit(null); load(); toast("Rekod dipadam"); }}
              onReassign={(per) => { setEdit(null); setReassign(per); }}
            />
          )}
        </div>
      ))}
      {reassign && (
        <ReassignModal
          person={reassign}
          onClose={() => setReassign(null)}
          onDone={() => { setReassign(null); load(); }}
        />
      )}
    </div>
  );
}

function ReassignModal({ person, onClose, onDone }) {
  const toast = useToast();
  const [toMno, setToMno] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const cleanTo = toMno.trim().toUpperCase();
    if (!cleanTo) return alert("Sila masukkan no ahli baharu");
    if (!confirm(`Sahkan pindah akaun dan emel ${person.email} ke no ahli ${cleanTo}?\n\nNo ahli ${person.member_no} akan direset kepada asal dan sedia didaftarkan semula.`)) return;

    setBusy(true);
    try {
      const res = await api.post("/persatuan/members/reassign-account", {
        from_member_no: person.member_no,
        to_member_no: cleanTo
      });
      toast(res.message || "Akaun berjaya dipindahkan ✅");
      onDone();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}>
      <form className="card" style={{ maxWidth: 480, width: "100%", margin: 0 }} onSubmit={submit}>
        <h3 style={{ margin: "0 0 .5rem", color: "var(--primary)" }}>🔄 Pindah Akaun & No Ahli</h3>
        <p className="small muted">
          Gunakan fungsi ini jika pendaftar tersilap memasukkan nombor ahli orang lain.
        </p>

        <div style={{ background: "rgba(255,255,255,0.04)", padding: ".8rem", borderRadius: 8, marginBottom: "1rem" }}>
          <div className="small"><b>No Ahli Asal:</b> <span className="chip">{person.member_no}</span></div>
          <div className="small" style={{ marginTop: 4 }}><b>Nama Pemilik Semasa:</b> {person.name}</div>
          <div className="small" style={{ marginTop: 4 }}><b>Emel Google Berdaftar:</b> {person.email}</div>
        </div>

        <label className="small">
          <b>Masukkan No Ahli Baharu (Pemilik Sebenar)</b>
          <input
            required
            placeholder="cth: SG2526013"
            value={toMno}
            onChange={(e) => setToMno(e.target.value.toUpperCase())}
            autoFocus
          />
        </label>

        <div className="note small" style={{ margin: "0.8rem 0" }}>
          ℹ️ <b>Kesan selepas pindahan:</b><br />
          1. Akaun Google ({person.email}), telefon, dan semua rekod kehadiran/bengkung akan berpindah ke nombor ahli baharu ({toMno || "..."}).<br />
          2. No ahli lama ({person.member_no}) akan direset kepada nama rasmi asal mengikut CSV dan sedia untuk didaftarkan semula oleh pemilik sebenar.
        </div>

        <div className="actions" style={{ display: "flex", gap: ".5rem" }}>
          <button className="btn" disabled={busy || !toMno.trim()}>
            {busy ? "Memindahkan…" : "Sahkan Pindahan"}
          </button>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            Batal
          </button>
        </div>
      </form>
    </div>
  );
}

function PersonForm({ init, belts, onClose, onSaved, onDeleted, onReassign }) {
  const [f, setF] = useState(init);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const save = (ev) => {
    ev.preventDefault();
    const body = { ...f, belt_id: f.belt_id ? Number(f.belt_id) : null, belt_date: f.belt_date || null, study_end: f.kind === "SG" ? (f.study_end || null) : null };
    (f.id ? api.put(`/persatuan/people/${f.id}`, body) : api.post("/persatuan/people", body)).then(onSaved).catch(fail);
  };
  const del = () => {
    if (!confirm(`Padam rekod ${f.name} (${f.member_no || f.email})? Tindakan ini tidak boleh dibatalkan.`)) return;
    api.del(`/persatuan/people/${f.id}`).then(onDeleted || onSaved).catch(fail);
  };
  return (
    <form className="card" onSubmit={save}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: ".5rem" }}>
        <h3 style={{ margin: 0 }}>{f.id ? "Kemas kini rekod" : "Tambah rekod"}</h3>
        {f.id && f.kind === "SG" && f.email && !f.email.endsWith("@pssgutm.local") && onReassign && (
          <button type="button" className="btn ghost small" onClick={() => onReassign(f)}>
            🔄 Pindah No Ahli
          </button>
        )}
      </div>
      <label className="small">No. ahli (cth SG2526001)<input value={f.member_no || ""} onChange={set("member_no")} placeholder="Kosongkan jika mahu sistem jana automatik" /></label>
      <label className="small">Nama penuh<input required value={f.name} onChange={set("name")} /></label>
      <label className="small">Emel Google (pilihan)<input type="email" value={f.email?.endsWith("@pssgutm.local") ? "" : (f.email || "")} onChange={set("email")} placeholder="Kosongkan jika belum ada emel" /></label>
      <label className="small">No. telefon<input value={f.phone} onChange={set("phone")} /></label>
      <label className="small">Jantina
        <select value={f.gender || "male"} onChange={set("gender")}><option value="male">Lelaki</option><option value="female">Perempuan</option></select></label>
      <label className="small">Jenis
        <select value={f.kind} onChange={set("kind")}><option value="SG">Ahli semasa (SG)</option><option value="SSG">Alumni (SSG)</option></select></label>
      <label className="small">Sesi masuk (4 digit, cth 2627 — kosong = sesi semasa)<input pattern="\d{4}" value={f.intake} onChange={set("intake")} /></label>
      {f.kind === "SG" && <>
        <label className="small">Tarikh tamat pengajian<input type="date" value={f.study_end} onChange={set("study_end")} /></label>
        <label className="small">Peringkat pengajian<input value={f.study_level} onChange={set("study_level")} /></label>
        <label className="small">Kolej<input value={f.college} onChange={set("college")} /></label>
        <label className="small">Blok<input value={f.block} onChange={set("block")} /></label>
      </>}
      <label className="check"><input type="checkbox" checked={f.is_coach} onChange={set("is_coach")} /> Jurulatih</label>
      <label className="check"><input type="checkbox" checked={f.active} onChange={set("active")} /> Ahli Aktif (jika tidak ditanda = Ahli Bersekutu)</label>
      <label className="small">Catatan<input value={f.note} onChange={set("note")} /></label>
      <div className="actions" style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn">Simpan</button>
        <button type="button" className="btn ghost" onClick={onClose}>Batal</button>
        {f.id && (
          <button type="button" className="link danger" style={{ marginLeft: "auto", color: "#e74c3c" }} onClick={del}>
            🗑️ Padam rekod ini
          </button>
        )}
      </div>
    </form>
  );
}

/* ---------- Tamat pengajian: SG -> SSG ---------- */
function Tamat() {
  const [rows, load] = useLoad("/persatuan/conversions");
  const [ext, setExt] = useState({});
  const act = (id, body) => api.post(`/persatuan/conversions/${id}`, body).then(load).catch(fail);
  if (!rows) return <p className="muted">Memuatkan…</p>;
  return (
    <div>
      <div className="note"><b>Tarikh tamat pengajian sudah tiba</b><br /><span className="small">Sahkan sama ada sudah tamat. "Tamat" menukar SG kepada SSG (no. menjadi SSG + sesi masuk). "Belum" melanjutkan tarikh tamat.</span></div>
      {rows.length === 0 && <p className="muted">Tiada yang menunggu pengesahan.</p>}
      {rows.map((p) => (
        <div className="card" key={p.id}>
          <b>{p.name}</b><br /><span className="small muted">{p.member_no} · tamat {fmtDate(p.study_end)}</span>
          <div className="actions">
            <button className="btn" onClick={() => confirm(`Tukar ${p.name} kepada alumni (SSG${p.intake})?`) && act(p.id, { action: "convert" })}>Tamat → SSG</button>
            <input type="date" value={ext[p.id] || ""} onChange={(e) => setExt({ ...ext, [p.id]: e.target.value })} />
            <button className="btn ghost" disabled={!ext[p.id]} onClick={() => act(p.id, { action: "extend", new_end: ext[p.id] })}>Belum, lanjut</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Import Excel & CSV ---------- */
function Import({ onDone }) {
  const ref = useRef();
  const csvRef = useRef();
  const [file, setFile] = useState(null);
  const [csvFile, setCsvFile] = useState(null);
  const [res, setRes] = useState(null);
  const [csvRes, setCsvRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);

  const run = (dry) => {
    setBusy(true);
    api.upload("/persatuan/import", file, { dry_run: dry ? "true" : "false" }).then((r) => { setRes(r); if (!dry) { setFile(null); onDone?.(); } }).catch(fail).finally(() => setBusy(false));
  };

  const runCsv = () => {
    if (!csvFile) return;
    setCsvBusy(true);
    api.upload("/persatuan/import-csv", csvFile).then((r) => {
      setCsvRes(r);
      setCsvFile(null);
      if (csvRef.current) csvRef.current.value = "";
      onDone?.();
    }).catch(fail).finally(() => setCsvBusy(false));
  };

  const downloadSampleCsv = (e) => {
    e.preventDefault();
    const content = "no ahli,nama,jantina,kolej,emel,telefon,sesi\nSG2627001,Muhammad Ali bin Abu,lelaki,KTDI,ali@graduate.utm.my,0123456789,2627\nSG2627002,Siti Nurhaliza binti Ahmad,perempuan,KTF,siti@graduate.utm.my,0198765432,2627";
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "contoh_ahli_pssgutm.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadCurrent = async (path, filename) => {
    try {
      const u = await api.blobUrl(path);
      const a = document.createElement("a");
      a.href = u;
      a.download = filename;
      a.click();
    } catch (err) { fail(err); }
  };

  return (
    <>
      <div className="card">
        <h3>📁 Import Senarai Ahli (Format CSV Ringkas — Disyorkan)</h3>
        <p className="small muted">
          Muat naik sekali di sini untuk kemas kini modul <b>Persatuan (Kehadiran & Direktori)</b> dan <b>Pengangkutan (Kelayakan Prebet/Ahli)</b> secara serentak.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: ".6rem", marginBottom: ".6rem" }}>
          <a href="#sample" onClick={downloadSampleCsv}>⬇️ Contoh templat (.csv)</a>
          <button type="button" className="btn ghost small" onClick={() => downloadCurrent("/persatuan/export-csv", "data_ahli_pssgutm.csv")}>
            📥 Muat turun data semasa (.csv)
          </button>
        </div>
        <input ref={csvRef} type="file" accept=".csv,text/csv,text/plain" onChange={(e) => { setCsvFile(e.target.files[0]); setCsvRes(null); }} />
        <div className="actions">
          <button className="btn" disabled={!csvFile || csvBusy} onClick={runCsv}>
            {csvBusy ? "Memproses…" : "Muat Naik & Selaraskan Ahli"}
          </button>
        </div>
        {csvRes && (
          <div className="note" style={{ cursor: "default" }}>
            <b>✓ Selesai Diselaraskan</b>
            <p className="small">Ditambah {csvRes.added} ahli baharu · Dikemas kini {csvRes.updated} ahli sedia ada</p>
            {csvRes.error_count > 0 && (
              <>
                <p className="error small">{csvRes.error_count} baris ada ralat:</p>
                {csvRes.errors.map((e, i) => <p className="small error" key={i}>{e}</p>)}
              </>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h3>📊 Import Penuh Format Excel (.xlsx)</h3>
        <p className="small muted">Guna fail format rasmi jika ada maklumat terperinci bengkung dan jawatan biro. Rekod dipadankan melalui emel.</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: ".6rem", marginBottom: ".6rem" }}>
          <a href="/format-import-PSSGUTM.xlsx" download>⬇️ Format import (.xlsx)</a>
          <button type="button" className="btn ghost small" onClick={() => downloadCurrent("/persatuan/export-excel", "data_persatuan_pssgutm.xlsx")}>
            📥 Muat turun data semasa (.xlsx)
          </button>
        </div>
        <input ref={ref} type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files[0]); setRes(null); }} />
        <div className="actions">
          <button className="btn ghost" disabled={!file || busy} onClick={() => run(true)}>1. Semak dahulu</button>
          <button className="btn" disabled={!file || busy || !res || !res.dry_run} onClick={() => run(false)}>2. Import</button>
        </div>
        {res && (
          <div className="note" style={{ cursor: "default" }}>
            <b>{res.dry_run ? "Semakan (belum disimpan)" : "Selesai diimport"}</b>
            <p className="small">Baharu {res.stats.people_new} · dikemas kini {res.stats.people_updated} · bengkung baharu {res.stats.belts_new + res.stats.belts_created_from_people} · jawatan baharu {res.stats.posts_new}</p>
            {res.error_count > 0 && <>
              <p className="error small">{res.error_count} baris bermasalah (baris ini dilangkau):</p>
              {res.errors.map((e, i) => <p className="small" key={i}>{e.sheet} baris {e.row}: {e.msg}</p>)}
            </>}
          </div>
        )}
      </div>
    </>
  );
}

/* ---------- Bengkung ---------- */
const BELT_SWATCHES = ["#f5f5f5", "#2c2c2c", "#2e7d32", "#c62828", "#f9a825", "#1565c0", "#6a1b9a", "#d4a94e"];

function Bengkung() {
  const [rows, load] = useLoad("/persatuan/belts");
  const [nf, setNf] = useState({ name: "", color: "#2c2c2c", cular_count: 0, cular_color: "#d4a94e" });
  const [editId, setEditId] = useState(null);
  const [ef, setEf] = useState({ name: "", color: "#2c2c2c", cular_count: 0, cular_color: "#d4a94e" });
  if (!rows) return <p className="muted">Memuatkan…</p>;
  const move = (i, d) => {
    const ids = rows.map((b) => b.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    api.put("/persatuan/belts/order", ids).then(load).catch(fail);
  };
  const saveEdit = (e) => {
    e.preventDefault();
    api.put(`/persatuan/belts/${editId}`, {
      name: ef.name,
      color: ef.color,
      cular_count: Number(ef.cular_count || 0),
      cular_color: ef.cular_color,
    }).then(() => { setEditId(null); load(); }).catch(fail);
  };
  return (
    <div className="card">
      <h3>Peringkat bengkung</h3>
      <p className="small muted">Dari paling bawah (atas senarai) ke paling atas. Tekan <b>Ubah</b> untuk tetapkan warna bengkung dan cular (belang) di hujung bar.</p>
      {rows.map((b, i) => (
        <div key={b.id} style={{ padding: ".65rem 0", borderBottom: "1px solid var(--line)" }}>
          <div className="row" style={{ flexWrap: "wrap", gap: ".5rem" }}>
            <span>{i + 1}. <b>{b.name}</b>{b.cular_count > 0 && <span className="small muted"> · {b.cular_count} cular</span>}</span>
            <span className="seg">
              <button onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
              <button onClick={() => move(i, 1)} disabled={i === rows.length - 1}>↓</button>
              <button onClick={() => {
                if (editId === b.id) setEditId(null);
                else {
                  setEditId(b.id);
                  setEf({
                    name: b.name,
                    color: b.color || "#2c2c2c",
                    cular_count: b.cular_count || 0,
                    cular_color: b.cular_color || "#d4a94e",
                  });
                }
              }}>Ubah</button>
              <button onClick={() => confirm(`Padam ${b.name}?`) && api.del(`/persatuan/belts/${b.id}`).then(load).catch(fail)}>Padam</button>
            </span>
          </div>
          <div style={{ marginTop: ".4rem" }}>
            <BeltBar name={b.name} color={b.color} cularCount={b.cular_count} cularColor={b.cular_color} />
          </div>
          {editId === b.id && (
            <form onSubmit={saveEdit} style={{ marginTop: ".7rem", padding: ".75rem", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: "1px solid var(--line)" }}>
              <label className="small">Nama bengkung<input required value={ef.name} onChange={(e) => setEf({ ...ef, name: e.target.value })} /></label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: ".8rem", marginTop: ".5rem" }}>
                <label className="small" style={{ flex: "1 1 130px" }}>
                  Warna bengkung
                  <div style={{ display: "flex", alignItems: "center", gap: ".4rem", marginTop: ".25rem" }}>
                    <input type="color" value={ef.color} onChange={(e) => setEf({ ...ef, color: e.target.value })} style={{ width: 42, height: 34, padding: 2 }} />
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {BELT_SWATCHES.map((c) => (
                        <button type="button" key={c} onClick={() => setEf({ ...ef, color: c })} style={{ width: 20, height: 20, borderRadius: "50%", background: c, border: ef.color === c ? "2px solid var(--accent)" : "1px solid rgba(255,255,255,0.3)", padding: 0, cursor: "pointer" }} />
                      ))}
                    </div>
                  </div>
                </label>
                <label className="small" style={{ flex: "0 1 110px" }}>
                  Bil. cular
                  <select value={ef.cular_count} onChange={(e) => setEf({ ...ef, cular_count: Number(e.target.value) })}>
                    {[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n === 0 ? "Tiada" : `${n} cular`}</option>)}
                  </select>
                </label>
                {ef.cular_count > 0 && (
                  <label className="small" style={{ flex: "1 1 130px" }}>
                    Warna cular
                    <div style={{ display: "flex", alignItems: "center", gap: ".4rem", marginTop: ".25rem" }}>
                      <input type="color" value={ef.cular_color} onChange={(e) => setEf({ ...ef, cular_color: e.target.value })} style={{ width: 42, height: 34, padding: 2 }} />
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        {BELT_SWATCHES.map((c) => (
                          <button type="button" key={c} onClick={() => setEf({ ...ef, cular_color: c })} style={{ width: 20, height: 20, borderRadius: "50%", background: c, border: ef.cular_color === c ? "2px solid var(--accent)" : "1px solid rgba(255,255,255,0.3)", padding: 0, cursor: "pointer" }} />
                        ))}
                      </div>
                    </div>
                  </label>
                )}
              </div>
              <div style={{ marginTop: ".6rem" }}>
                <BeltBar name={ef.name} color={ef.color} cularCount={ef.cular_count} cularColor={ef.cular_color} />
              </div>
              <div className="actions" style={{ marginTop: ".6rem" }}>
                <button className="btn small">Simpan</button>
                <button type="button" className="btn ghost small" onClick={() => setEditId(null)}>Batal</button>
              </div>
            </form>
          )}
        </div>
      ))}
      <form onSubmit={(e) => {
        e.preventDefault();
        api.post("/persatuan/belts", {
          name: nf.name,
          color: nf.color,
          cular_count: Number(nf.cular_count || 0),
          cular_color: nf.cular_color,
        }).then(() => { setNf({ name: "", color: "#2c2c2c", cular_count: 0, cular_color: "#d4a94e" }); load(); }).catch(fail);
      }} style={{ marginTop: "1rem" }}>
        <div className="row" style={{ flexWrap: "wrap", gap: ".5rem" }}>
          <input style={{ flex: "1 1 180px" }} placeholder="Bengkung baharu (di paling atas)" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} required />
          <input type="color" title="Warna bengkung" value={nf.color} onChange={(e) => setNf({ ...nf, color: e.target.value })} style={{ width: 44, height: 38, padding: 2 }} />
          <select style={{ width: "auto" }} value={nf.cular_count} onChange={(e) => setNf({ ...nf, cular_count: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n === 0 ? "0 cular" : `${n} cular`}</option>)}
          </select>
          {nf.cular_count > 0 && (
            <input type="color" title="Warna cular" value={nf.cular_color} onChange={(e) => setNf({ ...nf, cular_color: e.target.value })} style={{ width: 44, height: 38, padding: 2 }} />
          )}
          <button className="btn">Tambah</button>
        </div>
      </form>
    </div>
  );
}

/* ---------- Biro, seki, jawatan ---------- */
const BIRO_ORDER = ["BIT", "BKK", "BKU", "BLG", "BMM", "SATRIA"];

function sortBiros(list) {
  if (!list) return [];
  const tops = list.filter((b) => !b.parent_id);
  tops.sort((a, b) => {
    const ia = BIRO_ORDER.indexOf(a.name.toUpperCase());
    const ib = BIRO_ORDER.indexOf(b.name.toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.name.localeCompare(b.name);
  });
  const res = [];
  tops.forEach((top) => {
    res.push(top);
    const sekis = list.filter((b) => b.parent_id === top.id).sort((a, b) => a.name.localeCompare(b.name));
    res.push(...sekis);
  });
  list.filter((b) => b.parent_id && !tops.some((t) => t.id === b.parent_id)).forEach((o) => res.push(o));
  return res;
}

function Biro() {
  const [biros, load] = useLoad("/persatuan/biros");
  const [f, setF] = useState({ name: "", parent_id: "" });
  if (!biros) return <p className="muted">Memuatkan…</p>;
  const tops = biros.filter((b) => !b.parent_id);
  const sorted = sortBiros(biros);
  const save = (b, patch) => api.put(`/persatuan/biros/${b.id}`, {
    name: b.name,
    parent_id: b.parent_id,
    can_attendance: !!b.can_attendance,
    can_inventory: !!b.can_inventory,
    can_merchandise: !!b.can_merchandise,
    can_members: !!b.can_members,
    can_laman: !!b.can_laman,
    can_finance: !!b.can_finance,
    ...patch
  }).then(load).catch(fail);

  const PERM_BTNS = [
    ["can_attendance", "Kehadiran"],
    ["can_inventory", "Inventori"],
    ["can_merchandise", "Merchandise"],
    ["can_members", "Ahli"],
    ["can_laman", "Laman"],
    ["can_finance", "Kewangan"],
  ];

  return (
    <div>
      <div className="card">
        <h3>Biro dan sekretariat (seki)</h3>
        <p className="small muted">
          <b>MT &amp; Biro</b> boleh akses semua bahagian pengurusan persatuan (MT, Biro BKK &amp; Seki bawah BKK juga auto jadi admin transport).{" "}
          <b>Sekretariat (Seki)</b> hanya boleh akses bahagian yang dipilih di bawah sahaja.
        </p>
        {sorted.map((b) => (
          <div key={b.id} className={`biro-item ${b.parent_id ? "is-seki" : ""}`}>
            <div className="biro-head">
              <div>
                <b style={{ fontSize: "1rem" }}>{b.name}</b>{" "}
                {b.parent_id ? (
                  <span className="small muted">(seki bawah {biros.find((x) => x.id === b.parent_id)?.name || ""})</span>
                ) : (
                  <span className="chip" style={{ fontSize: ".72rem" }}>MT / Biro · Akses penuh</span>
                )}
              </div>
              <div className="biro-actions">
                <button className="link" onClick={() => { const n = prompt("Nama baharu", b.name); if (n && n.trim()) save(b, { name: n }); }}>Ubah</button>
                <button className="link" style={{ color: "#e74c3c" }} onClick={() => confirm(`Padam ${b.name}?`) && api.del(`/persatuan/biros/${b.id}`).then(load).catch(fail)}>Padam</button>
              </div>
            </div>
            <div className="seg biro-perms">
              {PERM_BTNS.map(([key, label]) => (
                <button key={key} className={b[key] ? "on" : ""} onClick={() => save(b, { [key]: !b[key] })}>{label}</button>
              ))}
            </div>
          </div>
        ))}
        <form className="row" style={{ marginTop: "1rem", flexWrap: "wrap", gap: ".5rem" }} onSubmit={(e) => { e.preventDefault(); api.post("/persatuan/biros", { name: f.name, parent_id: f.parent_id ? Number(f.parent_id) : null }).then(() => { setF({ name: "", parent_id: "" }); load(); }).catch(fail); }}>
          <input style={{ flex: "1 1 140px" }} placeholder="Nama biro / seki" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <select style={{ flex: "1 1 140px" }} value={f.parent_id} onChange={(e) => setF({ ...f, parent_id: e.target.value })}><option value="">Biro</option>{tops.map((b) => <option key={b.id} value={b.id}>Seki bawah {b.name}</option>)}</select>
          <button className="btn">Tambah</button>
        </form>
      </div>
      <PostAdd biros={biros} />
    </div>
  );
}

function PostAdd({ biros }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [found, setFound] = useState([]);
  const [pick, setPick] = useState(null);
  const [posts, setPosts] = useState([]);
  const [f, setF] = useState({ session: "", level: "Biro", biro_id: "", title: "" });
  useEffect(() => { if (q.length < 2) return setFound([]); const t = setTimeout(() => api.get(`/persatuan/people?q=${encodeURIComponent(q)}&limit=8`).then((r) => setFound(r.items)).catch(() => {}), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => { api.get("/persatuan/session").then((x) => setF((v) => (v.session ? v : { ...v, session: x.code }))).catch(() => {}); }, []);
  const loadPosts = (p) => api.get(`/persatuan/people/${p.id}`).then((r) => setPosts(r.posts));
  useEffect(() => { if (pick) loadPosts(pick); }, [pick]);
  const add = (e) => {
    e.preventDefault();
    api.post("/persatuan/posts", { person_id: pick.id, session: f.session, level: f.level, biro_id: f.level === "Satria" ? null : (f.biro_id ? Number(f.biro_id) : null), title: f.title })
      .then(() => { toast("Jawatan ditambah"); loadPosts(pick); }).catch(fail);
  };
  const SATRIA_ROLES = ["Pengarah", "Logistik & Inventori", "Bendahari", "Setiausaha"];
  return (
    <div className="card">
      <h3>Jawatan seseorang</h3>
      {!pick ? <>
        <input placeholder="Cari nama" value={q} onChange={(e) => setQ(e.target.value)} />
        {found.map((p) => <div className="row small" key={p.id} onClick={() => setPick(p)} style={{ cursor: "pointer" }}><span>{p.name}</span><span className="muted">{p.member_no}</span></div>)}
      </> : <>
        <p><b>{pick.name}</b> <button className="link" onClick={() => { setPick(null); setPosts([]); }}>tukar</button></p>
        {posts.map((j) => (
          <div className="row small" key={j.id}>
            <span><b>{j.title}</b> · {j.level === "Satria" ? "Satria (Persembahan)" : (j.seki ? `${j.seki} (${j.biro})` : j.biro)} · {j.label}</span>
            <span className="seg">
              <button className={j.current ? "on" : ""} onClick={() => api.put(`/persatuan/posts/${j.id}?current=${!j.current}`).then(() => loadPosts(pick)).catch(fail)}>Semasa</button>
              <button onClick={() => api.del(`/persatuan/posts/${j.id}`).then(() => loadPosts(pick)).catch(fail)}>Padam</button>
            </span>
          </div>
        ))}
        <form onSubmit={add}>
          <label className="small">Sesi jawatan (cth 2425)<input required pattern="\d{4}" value={f.session} onChange={(e) => setF({ ...f, session: e.target.value })} /></label>
          <label className="small">Peringkat
            <select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value, title: e.target.value === "Satria" && !SATRIA_ROLES.includes(f.title) ? "Pengarah" : f.title })}>
              <option>MT</option><option>Biro</option><option>Sekretariat</option><option>Satria</option>
            </select>
          </label>
          {f.level === "Satria" ? (
            <label className="small">Jawatan Satria (Persembahan Silat)
              <select value={SATRIA_ROLES.includes(f.title) ? f.title : ""} onChange={(e) => setF({ ...f, title: e.target.value })}>
                <option value="">-- Pilih jawatan Satria --</option>
                {SATRIA_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
          ) : (
            <label className="small">Biro / seki<select value={f.biro_id} onChange={(e) => setF({ ...f, biro_id: e.target.value })}><option value="">(tiada)</option>{biros.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          )}
          <label className="small">Jawatan<input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <button className="btn">Tambah jawatan</button>
        </form>
      </>}
    </div>
  );
}

/* ---------- Kehadiran (BLG / admin) ---------- */
function Kehadiran() {
  const toast = useToast();
  const [rows, load] = useLoad("/persatuan/attendances");
  const [sel, setSel] = useState(null);
  const [f, setF] = useState({ title: "Latihan", on_date: new Date().toISOString().slice(0, 10) });
  const [fbUrl, setFbUrl] = useState("");
  useEffect(() => {
    api.get("/persatuan/attendance-feedback-url").then((r) => setFbUrl(r.url || "")).catch(() => {});
  }, []);
  const saveFbUrl = (e) => {
    e.preventDefault();
    api.put("/persatuan/attendance-feedback-url", { url: fbUrl }).then((r) => {
      setFbUrl(r.url || "");
      toast("Pautan Google Form maklum balas disimpan ✅");
    }).catch(fail);
  };
  const downloadAllCsv = async () => {
    try {
      const u = await api.blobUrl("/persatuan/attendances/export-all/csv");
      const a = document.createElement("a");
      a.href = u;
      a.download = "kehadiran_keseluruhan.csv";
      a.click();
    } catch (err) { fail(err); }
  };
  if (sel) return <KehadiranDetail id={sel} onBack={() => { setSel(null); load(); }} />;
  return (
    <div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); api.post("/persatuan/attendances", f).then((a) => { toast(a.count > 0 ? "Sesi tarikh ini telah sedia ada / dibuka ✅" : "QR kehadiran dijana ✅"); setSel(a.id); }).catch(fail); }}>
        <h3>Kehadiran baharu</h3>
        <label className="small">Tajuk<input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="small">Tarikh<input type="date" required value={f.on_date} onChange={(e) => setF({ ...f, on_date: e.target.value })} /></label>
        <div className="actions">
          <button className="btn">Jana QR kehadiran</button>
          <button type="button" className="btn ghost" onClick={downloadAllCsv}>📥 Muat turun CSV Keseluruhan</button>
        </div>
      </form>
      <form className="card" onSubmit={saveFbUrl}>
        <h3>🔗 Pautan Google Form Maklum Balas</h3>
        <p className="small muted">Dipaparkan kepada ahli selepas imbas QR kehadiran. Boleh diubah bila-bila masa.</p>
        <label className="small">Pautan Borang
          <input type="url" placeholder="https://forms.gle/..." value={fbUrl} onChange={(e) => setFbUrl(e.target.value)} />
        </label>
        <div className="actions">
          <button className="btn small">Simpan Pautan</button>
        </div>
      </form>
      {rows?.map((a) => (
        <div className="card" key={a.id} onClick={() => setSel(a.id)} style={{ cursor: "pointer" }}>
          <b>{a.title}</b> <span className={`badge ${a.open ? "ok" : ""}`}>{a.open ? "Dibuka" : "Ditutup"}</span><br />
          <span className="small muted">{fmtDate(a.date)} · {a.count} hadir</span>
        </div>
      ))}
    </div>
  );
}

function KehadiranDetail({ id, onBack }) {
  const [d, load] = useLoad(`/persatuan/attendances/${id}`, [id]);
  const [qr, setQr] = useState(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState([]);
  useEffect(() => { api.get(`/persatuan/attendances/${id}/qr?base=${encodeURIComponent(window.location.origin)}`).then(setQr).catch(() => {}); }, [id]);
  useEffect(() => { if (q.length < 2) return setFound([]); const t = setTimeout(() => api.get(`/persatuan/people/search?q=${encodeURIComponent(q)}`).then(setFound).catch(() => {}), 250); return () => clearTimeout(t); }, [q]);
  const csv = async () => { const u = await api.blobUrl(`/persatuan/attendances/${id}/csv`); const a = document.createElement("a"); a.href = u; a.download = "kehadiran.csv"; a.click(); };
  if (!d) return <p className="muted">Memuatkan…</p>;
  return (
    <div>
      <button className="link" onClick={onBack}>← Senarai</button>
      <div className="card" style={{ textAlign: "center" }}>
        <h3>{d.title}</h3>
        <p className="small muted">{fmtDate(d.date)} · {d.count} hadir</p>
        {qr?.image ? <img src={qr.image} alt="QR kehadiran" style={{ width: 240, maxWidth: "80%", background: "#fff", padding: 8, borderRadius: 8 }} /> : <p className="small muted">QR tak tersedia. Kongsi pautan di bawah.</p>}
        {qr && <p className="small" style={{ wordBreak: "break-all" }}>{qr.url}</p>}
        <div className="actions">
          <button className="btn ghost" onClick={() => api.put(`/persatuan/attendances/${id}/open?open=${!d.open}`).then(load).catch(fail)}>{d.open ? "Tutup kehadiran" : "Buka semula"}</button>
          <button className="btn ghost" onClick={csv}>Muat turun CSV</button>
          <button className="btn ghost" onClick={() => confirm("Padam kehadiran ini?") && api.del(`/persatuan/attendances/${id}`).then(onBack).catch(fail)}>Padam</button>
        </div>
      </div>
      <div className="card">
        <h3>Isi manual</h3>
        <input placeholder="Cari nama" value={q} onChange={(e) => setQ(e.target.value)} />
        {found.map((p) => <div className="row small" key={p.id}><span>{p.name} <span className="muted">{p.member_no}</span></span><button className="btn ghost" onClick={() => api.post(`/persatuan/attendances/${id}/add`, { person_id: p.id }).then(() => { setQ(""); load(); }).catch(fail)}>Hadir</button></div>)}
      </div>
      <div className="card">
        <h3>Senarai hadir ({d.records.length})</h3>
        {d.records.map((r, i) => <div className="row small" key={r.id}><span>{i + 1}. {r.name} <span className="muted">{r.member_no}{r.manual ? " · manual" : ""}</span></span><button className="link" onClick={() => api.del(`/persatuan/attendances/${id}/records/${r.id}`).then(load).catch(fail)}>buang</button></div>)}
      </div>
      <div className="card">
        <h3>⭐ Maklum Balas Latihan ({d.feedbacks?.length || 0}){d.avg_rating ? ` · Purata ${d.avg_rating}/5` : ""}</h3>
        {(!d.feedbacks || d.feedbacks.length === 0) ? (
          <p className="small muted">Belum ada maklum balas daripada ahli.</p>
        ) : (
          d.feedbacks.map((fb) => (
            <div key={fb.id} style={{ padding: ".55rem 0", borderBottom: "1px solid var(--line)" }}>
              <div className="row small">
                <b>{fb.person_name} <span className="muted">({fb.member_no})</span></b>
                <span>{"⭐".repeat(fb.rating)} ({fb.rating}/5)</span>
              </div>
              {fb.comment && <p className="small muted" style={{ margin: ".25rem 0 0", whiteSpace: "pre-wrap" }}>{fb.comment}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------- Inventori ---------- */
function Inventori() {
  const toast = useToast();
  const [items, loadItems] = useLoad("/persatuan/inventory/items");
  const [loans, loadLoans] = useLoad("/persatuan/inventory/loans?open_only=false");
  const [bitPhone, setBitPhone] = useState("0192278390");
  const [nf, setNf] = useState({ name: "", category: "", total: 1, note: "", active: true });
  const [lend, setLend] = useState(null);   // item
  const [editItem, setEditItem] = useState(null);
  const fileRefs = useRef({});
  const reload = () => { loadItems(); loadLoans(); };
  const photo = async (name) => window.open(await api.blobUrl(`/persatuan/inventory/photo/${name}`), "_blank");

  useEffect(() => {
    api.get("/persatuan/inventory/bit-contact").then((r) => { if (r.bit_phone) setBitPhone(r.bit_phone); }).catch(() => {});
  }, []);

  const updateBitPhone = async () => {
    const val = prompt("Masukkan nombor WhatsApp wakil BIT untuk pinjaman barang:", bitPhone);
    if (val !== null && val.trim()) {
      try {
        await api.put("/persatuan/inventory/bit-contact", { bit_phone: val.trim() });
        setBitPhone(val.trim());
        toast("Nombor BIT dikemas kini ✅");
      } catch (err) { fail(err); }
    }
  };

  const uploadItemPhoto = async (iid, e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      await api.upload(`/persatuan/inventory/items/${iid}/image`, f);
      reload();
      toast("Gambar barang disimpan ✅");
    } catch (err) { fail(err); }
  };

  const deleteItemPhoto = async (iid) => {
    if (!confirm("Padam gambar barang ini?")) return;
    try {
      await api.del(`/persatuan/inventory/items/${iid}/image`);
      reload();
      toast("Gambar barang dipadam");
    } catch (err) { fail(err); }
  };

  if (!items) return <p className="muted">Memuatkan…</p>;
  const open = (loans || []).filter((l) => !l.returned_at);
  const cleanBitPhone = (bitPhone || "0192278390").replace(/\D/g, "").replace(/^6/, "");

  return (
    <div>
      <div className="card" style={{ background: "rgba(212,169,78,0.08)", border: "1px solid rgba(212,169,78,0.3)", marginBottom: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: ".6rem" }}>
          <div>
            <b style={{ color: "var(--primary)" }}>📞 Hubungi BIT / Logistik untuk Urusan Pinjam Barang</b><br />
            <span className="small muted">Nombor rujukan untuk ahli hubungi: <b>{bitPhone || "0192278390"}</b></span>
          </div>
          <div style={{ display: "flex", gap: ".4rem", flexWrap: "wrap" }}>
            <a
              className="btn ghost small"
              href={`https://wa.me/6${cleanBitPhone}?text=${encodeURIComponent("Salam BIT PSSGUTM, saya ingin meminjam barang persatuan.")}`}
              target="_blank"
              rel="noreferrer"
            >
              💬 WhatsApp BIT
            </a>
            <button className="btn ghost small" onClick={updateBitPhone}>
              ✏️ Tukar No BIT
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h3>Barang</h3>
        {items.map((i) => (
          <div key={i.id} style={{ padding: ".7rem 0", borderBottom: "1px solid var(--line)" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: ".6rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: ".6rem", flex: "1 1 200px", minWidth: 0 }}>
                {i.image ? (
                  <img src={imgUrl(i.image)} alt="" style={{ width: 44, height: 44, borderRadius: 8, objectFit: "cover", flexShrink: 0, border: "1px solid var(--line)" }} />
                ) : (
                  <div style={{ width: 44, height: 44, borderRadius: 8, background: "rgba(255,255,255,0.05)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: "1.2rem" }}>📦</div>
                )}
                <div style={{ minWidth: 0 }}>
                  <b>{i.name}</b> {i.category && <span className="chip">{i.category}</span>}{!i.active && <span className="badge bad">Tidak aktif</span>}<br />
                  <span className="small muted">
                    Baki ada: <strong style={{ color: "var(--primary)" }}>{i.available}</strong> / {i.total} unit{i.note ? ` · ${i.note}` : ""}
                  </span>
                </div>
              </div>
              <div className="seg" style={{ flexShrink: 0, flexWrap: "wrap", marginLeft: "auto" }}>
                <button disabled={!i.active || i.available < 1} onClick={() => setLend(i)}>Pinjam</button>
                <button onClick={() => setEditItem({ ...i })}>✏️ Edit</button>
                <input type="file" accept="image/*" style={{ display: "none" }} ref={(el) => (fileRefs.current[i.id] = el)} onChange={(e) => uploadItemPhoto(i.id, e)} />
                <button onClick={() => fileRefs.current[i.id]?.click()}>{i.image ? "📷 Tukar" : "📷 Gambar"}</button>
                {i.image && <button onClick={() => deleteItemPhoto(i.id)} title="Padam gambar">🗑️</button>}
                <button onClick={() => api.put(`/persatuan/inventory/items/${i.id}`, { ...i, active: !i.active }).then(reload).catch(fail)}>{i.active ? "Henti" : "Aktif"}</button>
              </div>
            </div>
            {editItem?.id === i.id && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  api.put(`/persatuan/inventory/items/${editItem.id}`, {
                    name: editItem.name,
                    category: editItem.category || "",
                    total: Number(editItem.total || 0),
                    note: editItem.note || "",
                    active: editItem.active,
                  }).then(() => { setEditItem(null); reload(); toast("Maklumat barang dikemas kini ✅"); }).catch(fail);
                }}
                style={{ marginTop: ".6rem", padding: ".6rem", borderRadius: 8, background: "rgba(255,255,255,0.03)", border: "1px solid var(--accent)" }}
              >
                <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                  <input style={{ flex: "1 1 160px" }} placeholder="Nama barang" required value={editItem.name} onChange={(e) => setEditItem({ ...editItem, name: e.target.value })} />
                  <input style={{ flex: "1 1 120px" }} placeholder="Kategori" value={editItem.category || ""} onChange={(e) => setEditItem({ ...editItem, category: e.target.value })} />
                  <input style={{ width: 90 }} type="number" min="0" placeholder="Jumlah" required value={editItem.total} onChange={(e) => setEditItem({ ...editItem, total: e.target.value })} />
                </div>
                <input style={{ marginTop: ".4rem" }} placeholder="Catatan (pilihan)" value={editItem.note || ""} onChange={(e) => setEditItem({ ...editItem, note: e.target.value })} />
                <div className="actions" style={{ marginTop: ".4rem" }}>
                  <button className="btn small">Simpan</button>
                  <button type="button" className="btn ghost small" onClick={() => setEditItem(null)}>Batal</button>
                </div>
              </form>
            )}
          </div>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); api.post("/persatuan/inventory/items", { ...nf, total: Number(nf.total) }).then(() => { setNf({ name: "", category: "", total: 1, note: "", active: true }); reload(); toast("Barang ditambah"); }).catch(fail); }}>
          <input placeholder="Nama barang baharu" required value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} />
          <input placeholder="Kategori (pilihan)" value={nf.category} onChange={(e) => setNf({ ...nf, category: e.target.value })} />
          <input placeholder="Catatan (pilihan)" value={nf.note} onChange={(e) => setNf({ ...nf, note: e.target.value })} />
          <input type="number" min="0" value={nf.total} onChange={(e) => setNf({ ...nf, total: e.target.value })} />
          <button className="btn">Tambah barang</button>
        </form>
      </div>
      {lend && <LendForm item={lend} onClose={() => setLend(null)} onDone={() => { setLend(null); reload(); toast("Pinjaman direkodkan"); }} />}
      <div className="card">
        <h3>Sedang dipinjam ({open.length})</h3>
        {open.map((l) => <LoanRow key={l.id} l={l} photo={photo} onChange={reload} />)}
        {open.length === 0 && <p className="muted small">Tiada.</p>}
      </div>
      <div className="card">
        <h3>Sejarah pulangan</h3>
        {(loans || []).filter((l) => l.returned_at).slice(0, 40).map((l) => (
          <div className="row small" key={l.id} style={{ display: "block", padding: ".5rem 0" }}>
            <span>
              <b>{l.item}</b> ×{l.qty} · {l.person}<br />
              <span className="muted">
                Mula pinjam: <b>{fmtDate(l.taken_at.slice(0, 10))}</b> · Dipulangkan: <b>{fmtDate(l.returned_at.slice(0, 10))}</b>
                {l.return_note ? ` · ${l.return_note}` : ""}
                {l.return_photo && <> · <button className="link" onClick={() => photo(l.return_photo)}>gambar pulang</button></>}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LendForm({ item, onClose, onDone }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState([]);
  const [who, setWho] = useState(null);
  const [f, setF] = useState({ qty: 1, taken_at: new Date().toISOString().slice(0, 10), due_date: "", note: "" });
  const [file, setFile] = useState(null);
  useEffect(() => { if (q.length < 2) return setFound([]); const t = setTimeout(() => api.get(`/persatuan/people/search?q=${encodeURIComponent(q)}`).then(setFound).catch(() => {}), 250); return () => clearTimeout(t); }, [q]);
  const submit = (e) => {
    e.preventDefault();
    const form = new FormData();
    form.append("item_id", item.id);
    form.append("person_id", who.id);
    form.append("qty", f.qty);
    form.append("taken_at", f.taken_at);
    form.append("due_date", f.due_date);
    form.append("note", f.note);
    if (file) form.append("file", file);
    const a = JSON.parse(localStorage.getItem("pssgutm_auth"));
    fetch(`${BASE}/persatuan/inventory/loans`, { method: "POST", headers: { Authorization: `Bearer ${a.token}` }, body: form })
      .then(async (r) => { if (!r.ok) throw new Error((await r.json()).detail || "Gagal"); onDone(); }).catch(fail);
  };
  return (
    <form className="card" onSubmit={submit}>
      <h3>Pinjam: {item.name}</h3>
      {!who ? <>
        <input placeholder="Cari nama peminjam" value={q} onChange={(e) => setQ(e.target.value)} />
        {found.map((p) => <div className="row small" key={p.id} onClick={() => setWho(p)} style={{ cursor: "pointer" }}><span>{p.name}</span><span className="muted">{p.member_no}</span></div>)}
      </> : <p><b>{who.name}</b> <button type="button" className="link" onClick={() => setWho(null)}>tukar</button></p>}
      <label className="small">Kuantiti (baki {item.available})<input type="number" min="1" max={item.available} value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>
      <label className="small">Tarikh mula pinjam<input type="date" required value={f.taken_at} onChange={(e) => setF({ ...f, taken_at: e.target.value })} /></label>
      <label className="small">Tarikh pulang dijangka<input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></label>
      <label className="small">Keadaan barang semasa dipinjam<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      <label className="small">Gambar keadaan barang (pilihan)<input type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0])} /></label>
      <div className="actions"><button className="btn" disabled={!who}>Rekod pinjaman</button><button type="button" className="btn ghost" onClick={onClose}>Batal</button></div>
    </form>
  );
}

function LoanRow({ l, photo, onChange }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [file, setFile] = useState(null);
  const back = (e) => {
    e.preventDefault();
    const form = new FormData();
    form.append("note", note);
    if (file) form.append("file", file);
    const a = JSON.parse(localStorage.getItem("pssgutm_auth"));
    fetch(`${BASE}/persatuan/inventory/loans/${l.id}/return`, { method: "POST", headers: { Authorization: `Bearer ${a.token}` }, body: form })
      .then(async (r) => { if (!r.ok) throw new Error((await r.json()).detail || "Gagal"); onChange(); }).catch(fail);
  };
  return (
    <div className="row small" style={{ display: "block", padding: ".6rem 0", borderBottom: "1px solid var(--line)" }}>
      <b>{l.item}</b> ×{l.qty} · {l.person} {l.overdue && <span className="badge bad">Lewat</span>}<br />
      <span className="muted">
        Mula pinjam: <b>{fmtDate(l.taken_at.slice(0, 10))}</b>{l.due_date ? ` · Jangka pulang: ${fmtDate(l.due_date)}` : ""}{l.taken_note ? ` · ${l.taken_note}` : ""}
        {l.taken_photo && <> · <button className="link" onClick={() => photo(l.taken_photo)}>gambar pinjam</button></>}
      </span>
      {!open ? <div style={{ marginTop: ".4rem" }}><button className="btn ghost small" onClick={() => setOpen(true)}>Rekod pulang</button></div> : (
        <form onSubmit={back} style={{ marginTop: ".5rem" }}>
          <input placeholder="Keadaan barang semasa dipulangkan" value={note} onChange={(e) => setNote(e.target.value)} />
          <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0])} />
          <div className="actions"><button className="btn small">Sahkan pulang</button><button type="button" className="btn ghost small" onClick={() => setOpen(false)}>Batal</button></div>
        </form>
      )}
    </div>
  );
}

/* ---------- Merchandise & Jual Beli BKU (Admin) ---------- */
function MerchandiseBKUAdmin() {
  const toast = useToast();
  const [data, load] = useLoad("/persatuan/bku/merchandise");
  const [edit, setEdit] = useState(null);
  const [nf, setNf] = useState({ name: "", category: "Merchandise", sub_category: "", price: 0, stock: 1, description: "", contact_phone: "", active: true });
  const fileRefs = useRef({});
  const addFormRef = useRef(null);
  const subRef = useRef(null);
  const addSubFor = (src) => {
    setEdit(null);
    setNf({
      name: src.name,
      category: src.category || "Merchandise",
      sub_category: "",
      price: src.price ?? 0,
      stock: 1,
      description: "",
      contact_phone: src.contact_phone || "",
      active: true,
    });
    setTimeout(() => {
      addFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      subRef.current?.focus();
    }, 60);
  };

  const uploadPhoto = async (id, e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      await api.upload(`/persatuan/bku/merchandise/${id}/image`, f);
      load();
      toast("Gambar produk dimuat naik ✅");
    } catch (err) { fail(err); }
  };

  const deletePhoto = async (id) => {
    if (!confirm("Padam gambar produk ini?")) return;
    try {
      await api.del(`/persatuan/bku/merchandise/${id}/image`);
      load();
      toast("Gambar dipadam");
    } catch (err) { fail(err); }
  };

  const remove = async (id, name) => {
    if (!confirm(`Padam produk '${name}'?`)) return;
    try {
      await api.del(`/persatuan/bku/merchandise/${id}`);
      load();
      toast("Produk dipadam");
    } catch (err) { fail(err); }
  };

  const saveNew = async (e) => {
    e.preventDefault();
    try {
      await api.post("/persatuan/bku/merchandise", {
        ...nf,
        price: Number(nf.price || 0),
        stock: Number(nf.stock || 0)
      });
      setNf({ name: "", category: "Merchandise", sub_category: "", price: 0, stock: 1, description: "", contact_phone: "", active: true });
      load();
      toast("Produk baharu ditambah ✅");
    } catch (err) { fail(err); }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/persatuan/bku/merchandise/${edit.id}`, {
        ...edit,
        price: Number(edit.price || 0),
        stock: Number(edit.stock || 0)
      });
      setEdit(null);
      load();
      toast("Produk dikemas kini ✅");
    } catch (err) { fail(err); }
  };

  if (!data) return <p className="muted">Memuatkan katalog BKU…</p>;
  const items = data.items || [];
  const covers = data.covers || {};
  const uniqueNames = Array.from(new Set(items.map((x) => (x.name || "").trim()).filter(Boolean)));
  const uploadCover = async (name, e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const form = new FormData();
      form.append("name", name);
      form.append("file", f);
      await sendForm("POST", "/persatuan/bku/merchandise/cover", form);
      load();
      toast(`Gambar pemuka untuk ${name} dimuat naik ✅`);
    } catch (err) { fail(err); }
  };
  const deleteCover = async (name) => {
    if (!confirm(`Padam gambar pemuka untuk '${name}'?`)) return;
    try {
      await api.del(`/persatuan/bku/merchandise/cover?name=${encodeURIComponent(name)}`);
      load();
      toast("Gambar pemuka dipadam");
    } catch (err) { fail(err); }
  };

  const grouped = [];
  const gmap = new Map();
  items.forEach((m) => {
    const k = (m.name || "").trim().toLowerCase();
    if (!gmap.has(k)) {
      const grp = { key: k, name: m.name, category: m.category, items: [] };
      gmap.set(k, grp);
      grouped.push(grp);
    }
    gmap.get(k).items.push(m);
  });

  return (
    <div>
      <div className="card" style={{ background: "rgba(212,169,78,0.08)", border: "1px solid rgba(212,169,78,0.3)" }}>
        <h3 style={{ margin: 0, color: "var(--primary)" }}>🛒 Pengurusan Merchandise &amp; Jual Beli (BKU)</h3>
        <p className="small muted" style={{ margin: ".4rem 0 0" }}>
          Setiap produk utama dihimpunkan dalam satu kad. Tekan <b>+ Design</b> pada kad produk untuk tambah variasi/sub-kategori baharu di bawahnya.
        </p>
      </div>

      <div className="card">
        <h3>Senarai Produk Merchandise ({grouped.length} produk · {items.length} variasi)</h3>
        {grouped.length === 0 && <p className="muted small">Belum ada produk didaftarkan.</p>}
        {grouped.map((g) => {
          const cov = covers[g.key];
          return (
            <div key={g.key} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: ".75rem", marginBottom: ".85rem", background: "rgba(255,255,255,0.02)" }}>
              {/* Kepala Kad Produk Utama */}
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: ".6rem", paddingBottom: ".6rem", borderBottom: "1px solid var(--line)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: ".65rem" }}>
                  {cov ? (
                    <img src={imgUrl(cov)} alt={g.name} style={{ width: 44, height: 44, borderRadius: 8, objectFit: "cover", border: "1px solid var(--accent)" }} />
                  ) : (
                    <div style={{ width: 44, height: 44, borderRadius: 8, background: "rgba(212,169,78,0.12)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.3rem" }}>🖼️</div>
                  )}
                  <div>
                    <b style={{ fontSize: "1.02rem" }}>{g.name}</b>{" "}
                    {g.category && <span className="chip">{g.category}</span>}{" "}
                    <span className="chip" style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>{g.items.length} variasi</span>
                  </div>
                </div>
                <div style={{ display: "flex", gap: ".4rem", flexWrap: "wrap", alignItems: "center" }}>
                  <label className="btn ghost small" style={{ cursor: "pointer" }}>
                    {cov ? "🖼️ Tukar Cover" : "🖼️ + Cover"}
                    <input type="file" accept="image/*" hidden onChange={(e) => uploadCover(g.name, e)} />
                  </label>
                  {cov && (
                    <button type="button" className="btn ghost small" style={{ color: "#e74c3c" }} onClick={() => deleteCover(g.name)} title="Padam gambar pemuka">✕</button>
                  )}
                  <button type="button" className="btn small" onClick={() => addSubFor(g.items[0])}>+ Design</button>
                </div>
              </div>

              {/* Senarai Sub-kategori / Design di dalam Produk */}
              <div style={{ paddingLeft: ".65rem", borderLeft: "2px solid rgba(212,169,78,0.35)", marginTop: ".5rem" }}>
                {g.items.map((m, idx) => (
                  <div key={m.id} style={{ padding: ".55rem 0", borderBottom: idx < g.items.length - 1 ? "1px solid var(--line)" : "none" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: ".6rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: ".7rem", flex: "1 1 200px", minWidth: 0 }}>
                        {m.image ? (
                          <img src={imgUrl(m.image)} alt="" style={{ width: 46, height: 46, borderRadius: 8, objectFit: "cover", flexShrink: 0, border: "1px solid var(--line)" }} />
                        ) : (
                          <div style={{ width: 46, height: 46, borderRadius: 8, background: "rgba(255,255,255,0.05)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: "1.3rem" }}>🥋</div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <b>↳ {m.sub_category || <span className="muted">(Tiada nama sub-kategori)</span>}</b>{" "}
                          {!m.active && <span className="badge bad">Tidak aktif</span>}<br />
                          <span className="small muted">
                            <b style={{ color: "var(--primary)" }}>RM{Number(m.price || 0).toFixed(2)}</b> · Stok: <b>{m.stock}</b> · WhatsApp: {m.contact_phone || data.default_phone}
                          </span>
                          {m.description && <p className="small muted" style={{ margin: ".15rem 0 0", whiteSpace: "pre-wrap" }}>{m.description}</p>}
                        </div>
                      </div>
                      <div className="seg" style={{ flexShrink: 0, flexWrap: "wrap", marginLeft: "auto" }}>
                        <button onClick={() => setEdit({ ...m })}>Ubah</button>
                        <input type="file" accept="image/*" style={{ display: "none" }} ref={(el) => (fileRefs.current[m.id] = el)} onChange={(e) => uploadPhoto(m.id, e)} />
                        <button onClick={() => fileRefs.current[m.id]?.click()}>{m.image ? "📷 Tukar" : "+ Gambar"}</button>
                        {m.image && <button onClick={() => deletePhoto(m.id)} title="Padam gambar">🗑️</button>}
                        <button onClick={() => api.put(`/persatuan/bku/merchandise/${m.id}`, { ...m, active: !m.active }).then(load).catch(fail)}>{m.active ? "Nyahaktif" : "Aktifkan"}</button>
                        <button onClick={() => remove(m.id, `${m.name}${m.sub_category ? ` (${m.sub_category})` : ""}`)} style={{ color: "#e74c3c" }}>Padam</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {edit ? (
        <form className="card" onSubmit={saveEdit}>
          <h3>Kemas kini: {edit.name}</h3>
          <label className="small">Nama produk<input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
          <label className="small">Kategori Utama<input value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} placeholder="cth: Pakaian, Tanjak, Cenderamata" /></label>
          <label className="small">Sub-kategori (pilihan)<input value={edit.sub_category || ""} onChange={(e) => setEdit({ ...edit, sub_category: e.target.value })} placeholder="cth: Design Rasmi, Lengan Panjang, Saiz L" /></label>
          <div style={{ display: "flex", gap: "1rem" }}>
            <label className="small" style={{ flex: 1 }}>Harga (RM)<input type="number" step="0.5" min="0" required value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></label>
            <label className="small" style={{ flex: 1 }}>Baki stok<input type="number" min="0" required value={edit.stock} onChange={(e) => setEdit({ ...edit, stock: e.target.value })} /></label>
          </div>
          <label className="small">No. WhatsApp tempahan (pilihan, lalai {data.default_phone})<input value={edit.contact_phone} onChange={(e) => setEdit({ ...edit, contact_phone: e.target.value })} placeholder="cth: 0192278390" /></label>
          <label className="small">Penerangan / saiz / info produk<textarea rows={3} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Aktif (papar kepada ahli)</label>
          <div className="actions">
            <button className="btn">Simpan perubahan</button>
            <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Batal</button>
          </div>
        </form>
      ) : (
        <form ref={addFormRef} className="card" onSubmit={saveNew}>
          <h3>{nf.name ? `+ Tambah Design / Sub-kategori untuk "${nf.name}"` : "+ Tambah Produk Merchandise"}</h3>
          <label className="small">Nama produk<input required placeholder="cth: Baju Silat Gayong PSSGUTM / Keychain" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} /></label>
          <label className="small">Kategori Utama<input placeholder="cth: Pakaian / Aksesori / Cenderamata" value={nf.category} onChange={(e) => setNf({ ...nf, category: e.target.value })} /></label>
          <label className="small">Sub-kategori / Nama Design<input ref={subRef} placeholder="cth: Design A / Edisi Terhad / Lengan Panjang" value={nf.sub_category} onChange={(e) => setNf({ ...nf, sub_category: e.target.value })} /></label>
          <div style={{ display: "flex", gap: "1rem" }}>
            <label className="small" style={{ flex: 1 }}>Harga (RM)<input type="number" step="0.5" min="0" required value={nf.price} onChange={(e) => setNf({ ...nf, price: e.target.value })} /></label>
            <label className="small" style={{ flex: 1 }}>Baki stok<input type="number" min="0" required value={nf.stock} onChange={(e) => setNf({ ...nf, stock: e.target.value })} /></label>
          </div>
          <label className="small">No. WhatsApp tempahan (pilihan, lalai {data.default_phone})<input value={nf.contact_phone} onChange={(e) => setNf({ ...nf, contact_phone: e.target.value })} placeholder="cth: 0192278390" /></label>
          <label className="small">Penerangan ringkas<textarea rows={2} placeholder="Saiz, warna, maklumat tempahan..." value={nf.description} onChange={(e) => setNf({ ...nf, description: e.target.value })} /></label>
          <button className="btn">Tambah ke katalog BKU</button>
        </form>
      )}
    </div>
  );
}


/* ---------- Kewangan & Yuran Persatuan (Admin / Bendahari) ---------- */
function Kewangan() {
  const toast = useToast();
  const [sub, setSub] = useState("ringkasan"); // ringkasan | yuran | caj | akaun
  const [summary, loadSummary] = useLoad("/persatuan/charges/summary");
  const [fees, loadFees] = useLoad("/persatuan/fees");
  const [charges, setCharges] = useState(null);
  const [payInfo, setPayInfo] = useState(null);
  const [qrUrl, setQrUrl] = useState("");
  const qrInputRef = useRef(null);
  const [filterFee, setFilterFee] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterIntake, setFilterIntake] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [intakesList, setIntakesList] = useState([]);
  const [assignIntakes, setAssignIntakes] = useState([]);
  const [q, setQ] = useState("");
  const blankFee = {
    title: "", session: "", amount: "", description: "", due_date: "", active: true,
    by_category: false, amount_aktif: "", amount_bersekutu: "", amount_mt_biro: "",
    pay_mode: "app", gform_url: "", auto_assign: "all_sg", auto_intakes: [],
  };
  const [editFee, setEditFee] = useState(null);
  const [nf, setNf] = useState(blankFee);
  const [assignModal, setAssignModal] = useState(null); // fee object for selective assign
  const [searchP, setSearchP] = useState("");
  const [foundP, setFoundP] = useState([]);
  const [pickedP, setPickedP] = useState([]);

  const loadPayInfo = () => {
    api.get("/persatuan/finance-payment-info").then((info) => {
      setPayInfo(info);
      if (info.has_qr) {
        api.blobUrl("/persatuan/finance-payment-info/qr").then(setQrUrl).catch(() => setQrUrl(""));
      } else {
        setQrUrl("");
      }
    }).catch(() => {});
  };

  const loadCharges = () => {
    const params = new URLSearchParams();
    if (filterFee) params.set("fee_id", filterFee);
    if (filterStatus) params.set("status", filterStatus);
    api.get(`/persatuan/charges?${params.toString()}`).then(setCharges).catch(fail);
  };

  useEffect(() => { loadCharges(); }, [filterFee, filterStatus]);
  useEffect(() => {
    loadPayInfo();
    api.get("/persatuan/directory?kind=SG&limit=1").then((r) => setIntakesList(r.sessions || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!assignModal || searchP.length < 2) { setFoundP([]); return; }
    const t = setTimeout(() => api.get(`/persatuan/people/search?q=${encodeURIComponent(searchP)}`).then(setFoundP).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [searchP, assignModal]);

  const reloadAll = () => { loadSummary(); loadFees(); loadCharges(); };

  const viewReceipt = async (cid) => {
    try {
      const u = await api.blobUrl(`/persatuan/charges/${cid}/receipt`);
      window.open(u, "_blank");
    } catch (e) { fail(e); }
  };

  const setChargeStatus = async (cid, status, note = "") => {
    try {
      await api.put(`/persatuan/charges/${cid}/status`, { status, note });
      toast(status === "paid" ? "Bayaran disahkan ✅" : status === "rejected" ? "Bayaran ditolak" : "Status dikemas kini");
      reloadAll();
    } catch (e) { fail(e); }
  };

  const delCharge = async (cid) => {
    if (!confirm("Padam caj ini daripada rekod ahli?")) return;
    try {
      await api.del(`/persatuan/charges/${cid}`);
      toast("Caj dipadam");
      reloadAll();
    } catch (e) { fail(e); }
  };

  const feePayload = (obj) => {
    const numOrNull = (v) => (v === "" || v == null ? null : Number(v));
    return {
      ...obj,
      amount: Number(obj.by_category ? (obj.amount_aktif || 0) : (obj.amount || 0)),
      due_date: obj.due_date || null,
      by_category: !!obj.by_category,
      amount_aktif: numOrNull(obj.amount_aktif),
      amount_bersekutu: numOrNull(obj.amount_bersekutu),
      amount_mt_biro: numOrNull(obj.amount_mt_biro),
      pay_mode: obj.pay_mode || "app",
      gform_url: obj.gform_url || "",
    };
  };

  const saveNewFee = async (e) => {
    e.preventDefault();
    try {
      const created = await api.post("/persatuan/fees", feePayload(nf));
      let msg = "Jenis yuran ditambah ✅";
      if (nf.auto_assign && created?.id) {
        const res = await api.post(`/persatuan/fees/${created.id}/assign`, { target: nf.auto_assign, intakes: nf.auto_intakes || [] });
        msg = `Yuran dicipta & dikenakan kepada ${res.added} ahli ✅`;
      }
      setNf(blankFee);
      toast(msg);
      reloadAll();
    } catch (e2) { fail(e2); }
  };

  const saveEditFee = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/persatuan/fees/${editFee.id}`, feePayload(editFee));
      setEditFee(null);
      toast("Yuran dikemas kini ✅");
      reloadAll();
    } catch (e2) { fail(e2); }
  };

  const assignTarget = async (fee, target, label) => {
    const sesNote = assignIntakes.length > 0 ? ` (sesi ${assignIntakes.join(", ")})` : " (semua sesi)";
    if (!confirm(`Kenakan "${fee.title}" kepada ${label}${sesNote}?`)) return;
    try {
      const res = await api.post(`/persatuan/fees/${fee.id}/assign`, { target, intakes: assignIntakes });
      toast(`Dikenakan kepada ${res.added} ahli ✅`);
      reloadAll();
    } catch (e) { fail(e); }
  };

  const assignSelected = async () => {
    if (!assignModal || pickedP.length === 0) return;
    try {
      const res = await api.post(`/persatuan/fees/${assignModal.id}/assign`, { person_ids: pickedP.map((x) => x.id) });
      toast(`Dikenakan kepada ${res.added} ahli ✅`);
      setAssignModal(null);
      setPickedP([]);
      setSearchP("");
      reloadAll();
    } catch (e) { fail(e); }
  };

  const delFee = async (fee) => {
    if (!confirm(`Padam jenis yuran "${fee.title}" BESERTA semua rekod caj ahli di bawahnya?`)) return;
    try {
      await api.del(`/persatuan/fees/${fee.id}?force=true`);
      toast("Yuran dan semua caj berkaitan dipadam");
      reloadAll();
    } catch (e) { fail(e); }
  };

  const pendingList = (charges || []).filter((c) => c.status === "pending");
  const filteredCharges = (charges || []).filter((c) => {
    if (filterIntake && (c.intake || "") !== filterIntake) return false;
    if (filterCat && (c.category || "") !== filterCat) return false;
    if (!q.trim()) return true;
    const ql = q.toLowerCase();
    return (c.person_name || "").toLowerCase().includes(ql) || (c.member_no || "").toLowerCase().includes(ql) || (c.title || "").toLowerCase().includes(ql);
  });

  const STATUS_BADGE = {
    paid: ["ok", "Dibayar"],
    pending: ["warn", "Menunggu Semakan"],
    unpaid: ["bad", "Belum Bayar"],
    rejected: ["bad", "Ditolak"],
    waived: ["", "Dikecualikan"],
  };

  return (
    <div>
      <div className="seg" style={{ marginBottom: ".8rem", flexWrap: "wrap" }}>
        <button className={sub === "ringkasan" ? "on" : ""} onClick={() => setSub("ringkasan")}>
          Ringkasan {pendingList.length > 0 && `(${pendingList.length})`}
        </button>
        <button className={sub === "yuran" ? "on" : ""} onClick={() => setSub("yuran")}>Tetapan Yuran</button>
        <button className={sub === "caj" ? "on" : ""} onClick={() => setSub("caj")}>Semua Caj Ahli</button>
        <button className={sub === "akaun" ? "on" : ""} onClick={() => setSub("akaun")}>Akaun &amp; QR</button>
      </div>

      {sub === "ringkasan" && (
        <div>
          {summary && (
            <div className="fin-admin-grid">
              <div className="card fin-kpi">
                <span className="small muted">Jumlah Dikenakan</span>
                <b>RM {Number(summary.total_owed || 0).toFixed(2)}</b>
              </div>
              <div className="card fin-kpi ok">
                <span className="small muted">Sudah Dikutip</span>
                <b>RM {Number(summary.total_paid || 0).toFixed(2)}</b>
              </div>
              <div className="card fin-kpi bad">
                <span className="small muted">Tertunggak</span>
                <b>RM {Number(summary.total_outstanding || 0).toFixed(2)}</b>
              </div>
              <div className="card fin-kpi">
                <span className="small muted">Dikecualikan</span>
                <b>RM {Number(summary.total_waived || 0).toFixed(2)}</b>
              </div>
            </div>
          )}

          {pendingList.length > 0 && (
            <div className="card" style={{ borderColor: "rgba(212,169,78,0.45)" }}>
              <h3>⏳ Menunggu Pengesahan ({pendingList.length})</h3>
              {pendingList.map((c) => (
                <div key={c.id} className="fin-charge-row">
                  <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                    <b>{c.person_name}</b> <span className="small muted">({c.member_no})</span><br />
                    <span className="small">{c.title}{c.session ? ` · ${c.session}` : ""} — <b style={{ color: "var(--primary)" }}>RM {Number(c.amount).toFixed(2)}</b></span><br />
                    <span className="small muted">
                      {c.payment_method || "Transfer"}{c.payment_note ? ` · ${c.payment_note}` : ""}
                      {c.paid_at ? ` · ${fmtDate(c.paid_at.slice(0, 10))}` : ""}
                    </span>
                  </div>
                  <div className="seg" style={{ flexWrap: "wrap" }}>
                    {c.receipt_file && <button onClick={() => viewReceipt(c.id)}>📄 Resit</button>}
                    <button className="on" onClick={() => setChargeStatus(c.id, "paid")}>✓ Sahkan</button>
                    <button onClick={() => { const r = prompt("Sebab penolakan (cth: resit kabur / jumlah tak cukup):"); if (r !== null) setChargeStatus(c.id, "rejected", r); }}>✗ Tolak</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="card">
            <h3>📊 Kutipan Mengikut Yuran</h3>
            {!summary ? <p className="muted">Memuatkan…</p> : summary.fees.length === 0 ? (
              <p className="small muted">Belum ada yuran dicipta. Pergi ke tab "Tetapan Yuran" untuk mula.</p>
            ) : (
              summary.fees.map((f) => {
                const pct = f.total > 0 ? Math.min(100, Math.round((f.paid / f.total) * 100)) : 0;
                return (
                  <div key={f.fee_id} style={{ padding: ".65rem 0", borderBottom: "1px solid var(--line)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: ".5rem", flexWrap: "wrap" }}>
                      <span><b>{f.title}</b> {f.session && <span className="chip">{f.session}</span>}</span>
                      <span className="small"><b>RM {Number(f.paid).toFixed(2)}</b> / RM {Number(f.total).toFixed(2)} ({f.members} ahli)</span>
                    </div>
                    <div className="fin-progress-bar" style={{ marginTop: ".4rem", height: 6 }}>
                      <div className="fin-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="small muted" style={{ marginTop: ".25rem" }}>
                      Tertunggak: RM {Number(f.unpaid).toFixed(2)} · Dikecualikan: RM {Number(f.waived).toFixed(2)} ({pct}%)
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {sub === "yuran" && (
        <div>
          {assignModal && (
            <div className="card" style={{ borderColor: "var(--primary)" }}>
              <h3>Kenakan "{assignModal.title}" kepada ahli tertentu</h3>
              <input placeholder="Cari nama atau no. ahli..." value={searchP} onChange={(e) => setSearchP(e.target.value)} />
              {foundP.map((p) => (
                <div key={p.id} className="row small" style={{ cursor: "pointer" }} onClick={() => {
                  if (!pickedP.some((x) => x.id === p.id)) setPickedP([...pickedP, p]);
                  setSearchP(""); setFoundP([]);
                }}>
                  <span>+ {p.name}</span><span className="muted">{p.member_no}</span>
                </div>
              ))}
              {pickedP.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: ".35rem", margin: ".6rem 0" }}>
                  {pickedP.map((p) => (
                    <span key={p.id} className="chip" style={{ cursor: "pointer" }} onClick={() => setPickedP(pickedP.filter((x) => x.id !== p.id))}>
                      {p.name} ✕
                    </span>
                  ))}
                </div>
              )}
              <div className="actions">
                <button className="btn" disabled={pickedP.length === 0} onClick={assignSelected}>Kenakan ({pickedP.length} ahli)</button>
                <button className="btn ghost" onClick={() => { setAssignModal(null); setPickedP([]); }}>Batal</button>
              </div>
            </div>
          )}

          {editFee ? (
            <form className="card" onSubmit={saveEditFee}>
              <h3>Ubah Yuran: {editFee.title}</h3>
              <label className="small">Nama Yuran<input required value={editFee.title} onChange={(e) => setEditFee({ ...editFee, title: e.target.value })} /></label>
              <label className="small" style={{ marginTop: ".3rem" }}>
                <input type="checkbox" checked={!!editFee.by_category} onChange={(e) => setEditFee({ ...editFee, by_category: e.target.checked })} />{" "}
                Kadar berbeza ikut kategori ahli (Aktif / Bersekutu / MT &amp; Biro)
              </label>
              <div style={{ display: "flex", gap: ".8rem", flexWrap: "wrap", marginTop: ".3rem" }}>
                <label className="small" style={{ flex: "1 1 120px" }}>Sesi (cth 2026/2027)<input value={editFee.session} onChange={(e) => setEditFee({ ...editFee, session: e.target.value })} /></label>
                {!editFee.by_category && (
                  <label className="small" style={{ flex: "1 1 120px" }}>Harga (RM)<input type="number" step="0.01" min="0" required value={editFee.amount} onChange={(e) => setEditFee({ ...editFee, amount: e.target.value })} /></label>
                )}
              </div>
              {editFee.by_category && (
                <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", marginTop: ".3rem" }}>
                  <label className="small" style={{ flex: "1 1 100px" }}>Ahli Aktif (RM)<input type="number" step="0.01" min="0" required value={editFee.amount_aktif ?? ""} onChange={(e) => setEditFee({ ...editFee, amount_aktif: e.target.value })} /></label>
                  <label className="small" style={{ flex: "1 1 100px" }}>Ahli Bersekutu (RM)<input type="number" step="0.01" min="0" required value={editFee.amount_bersekutu ?? ""} onChange={(e) => setEditFee({ ...editFee, amount_bersekutu: e.target.value })} /></label>
                  <label className="small" style={{ flex: "1 1 100px" }}>MT &amp; Biro (RM)<input type="number" step="0.01" min="0" required value={editFee.amount_mt_biro ?? ""} onChange={(e) => setEditFee({ ...editFee, amount_mt_biro: e.target.value })} /></label>
                </div>
              )}
              <label className="small" style={{ marginTop: ".3rem" }}>Kaedah Bayaran Ahli
                <select value={editFee.pay_mode || "app"} onChange={(e) => setEditFee({ ...editFee, pay_mode: e.target.value })}>
                  <option value="app">Guna App terus (QR &amp; Akaun Bank)</option>
                  <option value="gform">Melalui Google Form (+ resit pengesahan)</option>
                </select>
              </label>
              {editFee.pay_mode === "gform" && (
                <label className="small">Pautan Google Form<input type="url" required placeholder="https://forms.gle/..." value={editFee.gform_url || ""} onChange={(e) => setEditFee({ ...editFee, gform_url: e.target.value })} /></label>
              )}
              <label className="small">Tarikh Akhir (pilihan)<input type="date" value={editFee.due_date || ""} onChange={(e) => setEditFee({ ...editFee, due_date: e.target.value })} /></label>
              <label className="small">Penerangan<textarea rows={2} value={editFee.description} onChange={(e) => setEditFee({ ...editFee, description: e.target.value })} /></label>
              <div className="actions">
                <button className="btn">Simpan</button>
                <button type="button" className="btn ghost" onClick={() => setEditFee(null)}>Batal</button>
              </div>
            </form>
          ) : (
            <form className="card" onSubmit={saveNewFee}>
              <h3>+ Tetapkan Yuran / Bayaran Baharu</h3>
              <label className="small">Nama Yuran (cth: Yuran Sem 1 Ansuran 3, Kad Keahlian)<input required value={nf.title} onChange={(e) => setNf({ ...nf, title: e.target.value })} /></label>
              <label className="small" style={{ marginTop: ".3rem" }}>
                <input type="checkbox" checked={!!nf.by_category} onChange={(e) => setNf({ ...nf, by_category: e.target.checked })} />{" "}
                Kadar berbeza ikut kategori ahli (Aktif / Bersekutu / MT &amp; Biro)
              </label>
              <div style={{ display: "flex", gap: ".8rem", flexWrap: "wrap", marginTop: ".3rem" }}>
                <label className="small" style={{ flex: "1 1 120px" }}>Sesi (cth 2026/2027)<input value={nf.session} onChange={(e) => setNf({ ...nf, session: e.target.value })} /></label>
                {!nf.by_category && (
                  <label className="small" style={{ flex: "1 1 120px" }}>Harga (RM)<input type="number" step="0.01" min="0" required value={nf.amount} onChange={(e) => setNf({ ...nf, amount: e.target.value })} /></label>
                )}
              </div>
              {nf.by_category && (
                <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap", marginTop: ".3rem" }}>
                  <label className="small" style={{ flex: "1 1 100px" }}>Ahli Aktif (RM)<input type="number" step="0.01" min="0" required placeholder="25" value={nf.amount_aktif} onChange={(e) => setNf({ ...nf, amount_aktif: e.target.value })} /></label>
                  <label className="small" style={{ flex: "1 1 100px" }}>Ahli Bersekutu (RM)<input type="number" step="0.01" min="0" required placeholder="20" value={nf.amount_bersekutu} onChange={(e) => setNf({ ...nf, amount_bersekutu: e.target.value })} /></label>
                  <label className="small" style={{ flex: "1 1 100px" }}>MT &amp; Biro (RM)<input type="number" step="0.01" min="0" required placeholder="13" value={nf.amount_mt_biro} onChange={(e) => setNf({ ...nf, amount_mt_biro: e.target.value })} /></label>
                </div>
              )}
              <label className="small" style={{ marginTop: ".3rem" }}>Kaedah Bayaran Ahli
                <select value={nf.pay_mode} onChange={(e) => setNf({ ...nf, pay_mode: e.target.value })}>
                  <option value="app">Guna App terus (QR &amp; Akaun Bank)</option>
                  <option value="gform">Melalui Google Form (+ resit pengesahan)</option>
                </select>
              </label>
              {nf.pay_mode === "gform" && (
                <label className="small">Pautan Google Form<input type="url" required placeholder="https://forms.gle/..." value={nf.gform_url} onChange={(e) => setNf({ ...nf, gform_url: e.target.value })} /></label>
              )}
              <label className="small">Tarikh Akhir (pilihan)<input type="date" value={nf.due_date} onChange={(e) => setNf({ ...nf, due_date: e.target.value })} /></label>
              <label className="small">Penerangan (pilihan)<input value={nf.description} onChange={(e) => setNf({ ...nf, description: e.target.value })} /></label>
              <label className="small">Terus kenakan kepada ahli
                <select value={nf.auto_assign} onChange={(e) => setNf({ ...nf, auto_assign: e.target.value })}>
                  <option value="all_sg">Semua Ahli (SG) — ikut kategori masing-masing</option>
                  <option value="aktif">Ahli Aktif sahaja</option>
                  <option value="bersekutu">Ahli Bersekutu sahaja</option>
                  <option value="mt_biro">MT &amp; Biro / Satria sahaja</option>
                  <option value="">Jangan kenakan lagi (saya pilih nanti)</option>
                </select>
              </label>
              {nf.auto_assign && intakesList.length > 0 && (
                <div className="small" style={{ marginTop: ".35rem" }}>
                  <span className="muted">Sesi ahli dikenakan:</span>
                  <div style={{ display: "flex", gap: ".35rem", flexWrap: "wrap", marginTop: ".25rem" }}>
                    <button
                      type="button"
                      className={`chip ${nf.auto_intakes.length === 0 ? "on" : ""}`}
                      style={{ cursor: "pointer", border: nf.auto_intakes.length === 0 ? "1px solid var(--accent)" : "1px solid var(--line)", background: nf.auto_intakes.length === 0 ? "rgba(212,169,78,0.2)" : "transparent", color: "inherit" }}
                      onClick={() => setNf({ ...nf, auto_intakes: [] })}
                    >
                      Semua Sesi
                    </button>
                    {intakesList.map((s) => {
                      const on = nf.auto_intakes.includes(s);
                      return (
                        <button
                          key={s}
                          type="button"
                          className={`chip ${on ? "on" : ""}`}
                          style={{ cursor: "pointer", border: on ? "1px solid var(--accent)" : "1px solid var(--line)", background: on ? "rgba(212,169,78,0.2)" : "transparent", color: "inherit" }}
                          onClick={() => setNf({ ...nf, auto_intakes: on ? nf.auto_intakes.filter((x) => x !== s) : [...nf.auto_intakes, s] })}
                        >
                          {s}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <button className="btn">Cipta Yuran</button>
            </form>
          )}

          <div className="card">
            <h3>Senarai Jenis Yuran ({fees?.length || 0})</h3>
            {intakesList.length > 0 && fees?.length > 0 && (
              <div className="small" style={{ marginBottom: ".6rem" }}>
                <span className="muted">Tapis sesi sebelum klik (+ Semua Ahli / + Aktif / + Bersekutu / + MT/Biro):</span>
                <div style={{ display: "flex", gap: ".35rem", flexWrap: "wrap", marginTop: ".25rem" }}>
                  <button
                    type="button"
                    className={`chip ${assignIntakes.length === 0 ? "on" : ""}`}
                    style={{ cursor: "pointer", border: assignIntakes.length === 0 ? "1px solid var(--accent)" : "1px solid var(--line)", background: assignIntakes.length === 0 ? "rgba(212,169,78,0.2)" : "transparent", color: "inherit" }}
                    onClick={() => setAssignIntakes([])}
                  >
                    Semua Sesi
                  </button>
                  {intakesList.map((s) => {
                    const on = assignIntakes.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        className={`chip ${on ? "on" : ""}`}
                        style={{ cursor: "pointer", border: on ? "1px solid var(--accent)" : "1px solid var(--line)", background: on ? "rgba(212,169,78,0.2)" : "transparent", color: "inherit" }}
                        onClick={() => setAssignIntakes(on ? assignIntakes.filter((x) => x !== s) : [...assignIntakes, s])}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {!fees ? <p className="muted">Memuatkan…</p> : fees.length === 0 ? (
              <p className="small muted">Tiada yuran didaftarkan lagi.</p>
            ) : (
              fees.map((f) => (
                <div key={f.id} className="fin-charge-row">
                  <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                    <b>{f.title}</b> {f.session && <span className="chip">{f.session}</span>}{" "}
                    {f.pay_mode === "gform" && <span className="chip">Google Form</span>}<br />
                    <span className="small" style={{ color: "var(--primary)" }}>
                      {f.by_category
                        ? <b>Aktif RM{Number(f.amount_aktif || 0).toFixed(2)} · Bersekutu RM{Number(f.amount_bersekutu || 0).toFixed(2)} · MT/Biro RM{Number(f.amount_mt_biro || 0).toFixed(2)}</b>
                        : <b>RM {Number(f.amount).toFixed(2)}</b>}
                    </span>
                    {f.due_date && <span className="small muted"> · Akhir {fmtDate(f.due_date)}</span>}
                    {f.description && <div className="small muted">{f.description}</div>}
                  </div>
                  <div className="seg" style={{ flexWrap: "wrap" }}>
                    <button className="on" onClick={() => assignTarget(f, "all_sg", "SEMUA ahli (SG) ikut kategori masing-masing")}>+ Semua Ahli</button>
                    <button onClick={() => assignTarget(f, "aktif", "Ahli Aktif sahaja")}>+ Aktif</button>
                    <button onClick={() => assignTarget(f, "bersekutu", "Ahli Bersekutu sahaja")}>+ Bersekutu</button>
                    <button onClick={() => assignTarget(f, "mt_biro", "MT & Biro sahaja")}>+ MT/Biro</button>
                    <button onClick={() => { setAssignModal(f); setPickedP([]); }}>+ Pilih Ahli</button>
                    <button onClick={() => setEditFee({ ...f, due_date: f.due_date || "" })}>Ubah</button>
                    <button style={{ color: "#e74c3c" }} onClick={() => delFee(f)}>Padam</button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {sub === "caj" && (
        <div className="card">
          <h3>Senarai Caj &amp; Bayaran Ahli</h3>
          <input placeholder="Cari nama, no. ahli atau yuran…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap", margin: ".5rem 0 .8rem" }}>
            <select style={{ flex: "1 1 130px" }} value={filterFee} onChange={(e) => setFilterFee(e.target.value)}>
              <option value="">Semua yuran</option>
              {(fees || []).map((f) => <option key={f.id} value={f.id}>{f.title} ({f.session || "-"})</option>)}
            </select>
            <select style={{ flex: "1 1 120px" }} value={filterIntake} onChange={(e) => setFilterIntake(e.target.value)}>
              <option value="">Semua sesi</option>
              {intakesList.map((s) => <option key={s} value={s}>Sesi {s}</option>)}
            </select>
            <select style={{ flex: "1 1 120px" }} value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
              <option value="">Semua kategori</option>
              <option value="aktif">Ahli Aktif</option>
              <option value="bersekutu">Ahli Bersekutu</option>
              <option value="mt_biro">MT &amp; Biro / Satria</option>
            </select>
            <select style={{ flex: "1 1 120px" }} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">Semua status</option>
              <option value="unpaid">Belum Bayar</option>
              <option value="pending">Menunggu Semakan</option>
              <option value="paid">Dibayar</option>
              <option value="rejected">Ditolak</option>
              <option value="waived">Dikecualikan</option>
            </select>
          </div>
          {!charges ? <p className="muted">Memuatkan…</p> : filteredCharges.length === 0 ? (
            <p className="small muted">Tiada rekod caj.</p>
          ) : (
            filteredCharges.map((c) => {
              const [cls, lbl] = STATUS_BADGE[c.status] || ["", c.status];
              const CAT_LBL = { mt_biro: "MT & Biro", aktif: "Ahli Aktif", bersekutu: "Ahli Bersekutu" };
              const isPaid = c.status === "paid";
              return (
                <div key={c.id} className="fin-charge-row">
                  <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: ".4rem", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={isPaid}
                        onChange={() => setChargeStatus(c.id, isPaid ? "unpaid" : "paid")}
                        title={isPaid ? "Tandakan belum bayar" : "Tandakan sudah bayar"}
                      />
                      <b>{c.person_name}</b>
                    </label>{" "}
                    <span className="small muted">{c.member_no}{c.intake ? ` · Sesi ${c.intake}` : ""}</span>{" "}
                    {c.category && <span className="chip">{CAT_LBL[c.category] || c.category}</span>}{" "}
                    <span className={`badge ${cls}`}>{lbl}</span><br />
                    <span className="small">{c.title}{c.session ? ` · ${c.session}` : ""} — <b>RM {Number(c.amount).toFixed(2)}</b></span>
                    {c.payment_note && <div className="small muted">{c.payment_method ? `${c.payment_method} · ` : ""}{c.payment_note}</div>}
                  </div>
                  <div className="seg" style={{ flexWrap: "wrap" }}>
                    {c.receipt_file && <button onClick={() => viewReceipt(c.id)}>📄 Resit</button>}
                    {!isPaid && <button className="on" onClick={() => setChargeStatus(c.id, "paid")}>✓ Sudah Bayar</button>}
                    {c.status !== "waived" && <button onClick={() => setChargeStatus(c.id, "waived")}>Kecuali</button>}
                    {c.status === "waived" && <button onClick={() => setChargeStatus(c.id, "unpaid")}>Batal Kecuali</button>}
                    {isPaid && <button onClick={() => setChargeStatus(c.id, "unpaid")}>Batal Lunas</button>}
                    <button style={{ color: "#e74c3c" }} onClick={() => delCharge(c.id)}>Padam</button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {sub === "akaun" && (
        <div>
          <form className="card" onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await api.put("/persatuan/finance-payment-info", {
                bank: payInfo?.bank || "",
                account_no: payInfo?.account_no || "",
                account_name: payInfo?.account_name || "",
                note: payInfo?.note || "",
              });
              setPayInfo(res);
              toast("Maklumat akaun persatuan disimpan ✅");
            } catch (err) { fail(err); }
          }}>
            <h3>🏦 Akaun Bank Persatuan (Yuran)</h3>
            <p className="small muted">Maklumat ini dipaparkan kepada ahli di halaman Status Kewangan semasa hendak membayar yuran.</p>
            <label className="small">Nama Bank<input placeholder="cth: Bank Islam / Maybank" value={payInfo?.bank || ""} onChange={(e) => setPayInfo({ ...(payInfo || {}), bank: e.target.value })} /></label>
            <label className="small">No. Akaun<input placeholder="cth: 012345678901" value={payInfo?.account_no || ""} onChange={(e) => setPayInfo({ ...(payInfo || {}), account_no: e.target.value })} /></label>
            <label className="small">Nama Pemegang Akaun<input placeholder="cth: PSSGUTM" value={payInfo?.account_name || ""} onChange={(e) => setPayInfo({ ...(payInfo || {}), account_name: e.target.value })} /></label>
            <label className="small">Catatan / Arahan Rujukan (pilihan)<input placeholder="cth: Letak nama & no. ahli di ruangan rujukan" value={payInfo?.note || ""} onChange={(e) => setPayInfo({ ...(payInfo || {}), note: e.target.value })} /></label>
            <button className="btn" style={{ marginTop: ".6rem" }}>Simpan Maklumat Akaun</button>
          </form>

          <div className="card">
            <h3>📱 Kod QR DuitNow / Bank Persatuan</h3>
            {qrUrl ? (
              <div style={{ textAlign: "center", margin: ".8rem 0" }}>
                <img src={qrUrl} alt="QR Persatuan" style={{ maxWidth: 260, width: "100%", borderRadius: 12, background: "#fff", padding: 8, border: "1px solid var(--line)" }} />
              </div>
            ) : (
              <p className="small muted">Belum ada gambar QR dimuat naik.</p>
            )}
            <input
              ref={qrInputRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  await api.upload("/persatuan/finance-payment-info/qr", f);
                  toast("Gambar QR persatuan dimuat naik ✅");
                  loadPayInfo();
                } catch (err) { fail(err); }
                e.target.value = "";
              }}
            />
            <div className="actions">
              <button type="button" className="btn" onClick={() => qrInputRef.current?.click()}>
                {qrUrl ? "📷 Tukar Gambar QR" : "📷 Muat Naik Gambar QR"}
              </button>
              {qrUrl && (
                <button type="button" className="btn ghost" style={{ color: "#e74c3c" }} onClick={async () => {
                  if (!confirm("Padam gambar QR persatuan?")) return;
                  try {
                    await api.del("/persatuan/finance-payment-info/qr");
                    toast("Gambar QR dipadam");
                    loadPayInfo();
                  } catch (err) { fail(err); }
                }}>
                  Padam QR
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


/* ---------- Laman: pengumuman, kebajikan, teks halaman, maklum balas (admin) ---------- */
function Laman() {
  const [sec, setSec] = useState("pengumuman");
  const [titles, setTitles] = useState({});
  useEffect(() => { api.get("/laman/home").then((h) => setTitles(h.titles || {})).catch(() => {}); }, [sec]);
  return (
    <div>
      <div className="seg" style={{ marginBottom: ".6rem", flexWrap: "wrap" }}>
        {[["pengumuman", titles.pengumuman || "Pengumuman"], ["event", titles.event || "Event"], ["kebajikan", titles.kebajikan || "News"], ["teks", "Teks halaman"], ["rekaan", "Rekaan & nama"], ["maklum", "Maklum balas"]].map(([k, l]) => <button key={k} className={sec === k ? "on" : ""} onClick={() => setSec(k)}>{l}</button>)}
      </div>
      {["pengumuman", "event", "kebajikan"].includes(sec) && <Notices key={sec} kind={sec} label={titles[sec]} />}
      {sec === "rekaan" && <Rekaan />}
      {sec === "teks" && <Texts />}
      {sec === "maklum" && <Feedbacks />}
    </div>
  );
}

function Notices({ kind, label }) {
  const toast = useToast();
  const [rows, load] = useLoad(`/laman/notices?kind=${kind}&all=true`, [kind]);
  const [f, setF] = useState(null);
  const open = (n) => setF(n ? { ...n, on_date: n.date, file: null } : { title: "", body: "", link: "", on_date: "", active: true, file: null });
  const save = (e) => {
    e.preventDefault();
    const form = new FormData();
    form.append("kind", kind); form.append("title", f.title); form.append("body", f.body || ""); form.append("link", f.link || "");
    form.append("on_date", f.on_date || ""); form.append("active", f.active ? "true" : "false");
    if (f.remove_image) form.append("remove_image", "true");
    if (f.file) form.append("file", f.file);
    sendForm(f.id ? "PUT" : "POST", f.id ? `/laman/notices/${f.id}` : "/laman/notices", form)
      .then(() => { setF(null); load(); toast("Disimpan"); }).catch(fail);
  };
  return (
    <div>
      {!f && <button className="btn" onClick={() => open(null)}>+ {label || kind} baharu</button>}
      {f && (
        <form className="card" onSubmit={save}>
          <label className="small">Tajuk<input required maxLength={160} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label className="small">Isi<textarea rows={5} value={f.body || ""} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
          <label className="small">Tarikh<input type="date" value={f.on_date || ""} onChange={(e) => setF({ ...f, on_date: e.target.value })} /></label>
          <label className="small">Pautan (pilihan)<input value={f.link || ""} onChange={(e) => setF({ ...f, link: e.target.value })} /></label>
          <label className="small">Gambar (pilihan, JPG/PNG)<input type="file" accept="image/*" onChange={(e) => setF({ ...f, file: e.target.files[0] })} /></label>
          {f.image && !f.file && <label className="check"><input type="checkbox" checked={!!f.remove_image} onChange={(e) => setF({ ...f, remove_image: e.target.checked })} /> Buang gambar sedia ada</label>}
          <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Dipaparkan kepada ahli</label>
          <div className="actions"><button className="btn">Simpan</button><button type="button" className="btn ghost" onClick={() => setF(null)}>Batal</button></div>
        </form>
      )}
      {rows?.map((n) => (
        <div className="card row" key={n.id}>
          <span>{n.image && <img src={imgUrl(n.image)} alt="" style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8, marginRight: 8, verticalAlign: "middle" }} />}<b>{n.title}</b> {!n.active && <span className="badge bad">Disorok</span>}<br /><small className="muted">{fmtDate(n.date)}</small></span>
          <span className="seg"><button onClick={() => open(n)}>Ubah</button><button onClick={() => confirm("Padam?") && api.del(`/laman/notices/${n.id}`).then(load).catch(fail)}>Padam</button></span>
        </div>
      ))}
    </div>
  );
}

const PATS = [["batik", "Batik"], ["kawung", "Kawung"], ["sisik", "Sisik naga"], ["tumpal", "Tumpal"], ["luk", "Luk"], ["polos", "Polos"]];
const TITLE_KEYS = [["sistem", "Sistem & Aplikasi"], ["pengumuman", "Pengumuman"], ["event", "Event"], ["jadual", "Jadual Latihan"], ["kebajikan", "Bahagian bawah (asal: News)"]];

function SesiForm() {
  const toast = useToast();
  const [s, setS] = useState(null);
  const [code, setCode] = useState("");
  const load = () => api.get("/persatuan/session").then((x) => { setS(x); setCode(x.code); }).catch(fail);
  useEffect(() => { load(); }, []);
  if (!s) return null;
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); api.put("/persatuan/session", { code }).then(() => { load(); toast("Sesi dikemas kini"); }).catch(fail); }}>
      <h3>Sesi semasa</h3>
      <p className="small muted">Sekarang: <b>{s.label}</b>. Bila intake baharu masuk, tukar kepada sesi baharu (cth 2728 = 2027/28). Laman depan, kehadiran dan sesi layak transport akan ikut.</p>
      <label className="small">Kod sesi (4 digit)<input required pattern="\d{4}" value={code} onChange={(e) => setCode(e.target.value)} /></label>
      <div className="actions"><button className="btn">Simpan sesi</button></div>
    </form>
  );
}

function Rekaan() {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [titles, setTitles] = useState(null);
  const [bg, setBg] = useState(null);
  const [poster, setPoster] = useState(null);
  const [rmBg, setRmBg] = useState(false);
  const [rmPoster, setRmPoster] = useState(false);
  const load = () => api.get("/laman/home").then((h) => { setD(h.design); setTitles(h.titles); }).catch(fail);
  useEffect(() => { load(); }, []);
  if (!d || !titles) return <p className="muted">Memuatkan…</p>;
  const saveDesign = (e) => {
    e.preventDefault();
    const form = new FormData();
    form.append("mode", d.mode); form.append("pattern", d.pattern);
    form.append("remove_bg", rmBg ? "true" : "false"); form.append("remove_poster", rmPoster ? "true" : "false");
    if (bg) form.append("bg", bg);
    if (poster) form.append("poster", poster);
    sendForm("PUT", "/laman/design", form).then(() => { setBg(null); setPoster(null); setRmBg(false); setRmPoster(false); load(); toast("Disimpan"); }).catch(fail);
  };
  return (
    <div>
      <SesiForm />
      <form className="card" onSubmit={saveDesign}>
        <h3>Rekaan muka depan</h3>
        <div className="seg">
          <button type="button" className={d.mode === "corak" ? "on" : ""} onClick={() => setD({ ...d, mode: "corak" })}>Corak</button>
          <button type="button" className={d.mode === "gambar" ? "on" : ""} onClick={() => setD({ ...d, mode: "gambar" })}>Gambar</button>
        </div>
        {d.mode === "corak" && (
          <div className="seg" style={{ flexWrap: "wrap", marginTop: ".5rem" }}>
            {PATS.map(([k, l]) => <button type="button" key={k} className={d.pattern === k ? "on" : ""} onClick={() => setD({ ...d, pattern: k })}>{l}</button>)}
          </div>
        )}
        {d.mode === "gambar" && (
          <>
            <label className="small">Gambar latar (JPG/PNG)<input type="file" accept="image/*" onChange={(e) => setBg(e.target.files[0])} /></label>
            {d.bg && !bg && <label className="check"><input type="checkbox" checked={rmBg} onChange={(e) => setRmBg(e.target.checked)} /> Buang gambar sedia ada</label>}
          </>
        )}
        <label className="small">Gambar poster (pilihan, dipaparkan di bawah jadual)<input type="file" accept="image/*" onChange={(e) => setPoster(e.target.files[0])} /></label>
        {d.poster && !poster && <label className="check"><input type="checkbox" checked={rmPoster} onChange={(e) => setRmPoster(e.target.checked)} /> Buang poster sedia ada</label>}
        <div className="actions"><button className="btn">Simpan rekaan</button></div>
      </form>
      <form className="card" onSubmit={(e) => { e.preventDefault(); api.put("/laman/titles", { titles }).then(() => { load(); toast("Disimpan"); }).catch(fail); }}>
        <h3>Nama bahagian</h3>
        {TITLE_KEYS.map(([k, l]) => (
          <label className="small" key={k}>{l}<input maxLength={40} value={titles[k] || ""} onChange={(e) => setTitles({ ...titles, [k]: e.target.value })} /></label>
        ))}
        <div className="actions"><button className="btn">Simpan nama</button></div>
      </form>
    </div>
  );
}

function Texts() {
  const toast = useToast();
  const [key, setKey] = useState("panduan");
  const [body, setBody] = useState("");
  const [qc, setQc] = useState([]);
  useEffect(() => {
    api.get(`/laman/page/${key}`).then((p) => setBody(p.body)).catch(fail);
    if (key === "hubungi") {
      api.get("/laman/quick-contacts").then((r) => setQc(r.items || [])).catch(() => {});
    }
  }, [key]);
  const saveQc = () => {
    const clean = qc.filter((x) => x.label.trim() && x.phone.trim());
    api.put("/laman/quick-contacts", { items: clean })
      .then((r) => { setQc(r.items || []); toast("Senarai Hubungi Pantas disimpan ✅"); })
      .catch(fail);
  };
  return (
    <div>
      <div className="card">
        <div className="seg">{[["panduan", "Panduan"], ["hubungi", "Hubungi"], ["sokongan", "Sokongan"]].map(([k, l]) => <button key={k} className={key === k ? "on" : ""} onClick={() => setKey(k)}>{l}</button>)}</div>
        <textarea rows={10} maxLength={8000} value={body} onChange={(e) => setBody(e.target.value)} />
        <button className="btn" onClick={() => api.put(`/laman/page/${key}`, { body }).then(() => toast("Disimpan")).catch(fail)}>Simpan</button>
      </div>
      {key === "hubungi" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>📞 Senarai Nombor Hubungi Pantas</h3>
          <p className="small muted">Nombor di bawah dipaparkan di halaman <b>Hubungi</b> untuk ahli terus WhatsApp. Anda boleh ubah, padam atau tambah sebanyak mana nombor.</p>
          {qc.map((item, idx) => (
            <div key={idx} style={{ display: "grid", gap: ".4rem", padding: ".6rem", marginBottom: ".5rem", borderRadius: 10, border: "1px solid var(--line)", background: "rgba(255,255,255,0.02)" }}>
              <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                <input
                  style={{ flex: "1 1 160px" }}
                  placeholder="Label (cth: BIT / BKU / Presiden)"
                  value={item.label}
                  onChange={(e) => setQc(qc.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
                />
                <input
                  style={{ flex: "1 1 130px" }}
                  placeholder="No. Telefon (cth: 0138700633)"
                  value={item.phone}
                  onChange={(e) => setQc(qc.map((x, i) => (i === idx ? { ...x, phone: e.target.value } : x)))}
                />
              </div>
              <div style={{ display: "flex", gap: ".5rem", alignItems: "center" }}>
                <input
                  style={{ flex: 1 }}
                  placeholder="Mesej automatik WhatsApp (pilihan)"
                  value={item.message || ""}
                  onChange={(e) => setQc(qc.map((x, i) => (i === idx ? { ...x, message: e.target.value } : x)))}
                />
                <button type="button" className="btn ghost small" style={{ color: "#e74c3c" }} onClick={() => setQc(qc.filter((_, i) => i !== idx))}>Padam</button>
              </div>
            </div>
          ))}
          <div className="actions">
            <button type="button" className="btn ghost small" onClick={() => setQc([...qc, { label: "", phone: "", message: "" }])}>+ Tambah Nombor</button>
            <button type="button" className="btn small" onClick={saveQc}>Simpan Hubungi Pantas</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Feedbacks() {
  const [rows, load] = useLoad("/laman/feedback");
  if (!rows) return <p className="muted">Memuatkan…</p>;
  return (
    <div>
      {rows.length === 0 && <p className="muted">Tiada maklum balas.</p>}
      {rows.map((f) => (
        <div className="card" key={f.id} style={f.read ? { opacity: .65 } : null}>
          <b>{f.name}</b> <span className="small muted">{f.member_no} · {fmtDate(f.at.slice(0, 10))}</span>
          <p style={{ whiteSpace: "pre-wrap" }}>{f.message}</p>
          <button className="link" onClick={() => api.put(`/laman/feedback/${f.id}?read=${!f.read}`).then(load).catch(fail)}>{f.read ? "Tandakan belum dibaca" : "Tandakan dibaca"}</button>
        </div>
      ))}
    </div>
  );
}
