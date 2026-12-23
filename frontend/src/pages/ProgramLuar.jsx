import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, fmtDate, fmtTime } from "../api.js";
import { useToast } from "../components/Toast.jsx";

const DIR = { going: "Pergi", returning: "Balik" };
const EVENT = { open: ["Senarai belum disahkan", "warn"], finalised: ["Senarai disahkan", "ok"], cancelled: ["Dibatalkan", "bad"] };
const PAY = { unpaid: "Belum bayar", pending: "Menunggu pengesahan", paid: "Dah bayar ✅", rejected: "Resit ditolak", void: "Tiada bayaran" };

export function ProgramLuarList() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get("/programs").then(setRows).catch((e) => setErr(e.message || "Gagal memuatkan"));
  }, []);

  if (err) return <div className="card"><p className="error">{err}</p></div>;
  if (!rows) return <p className="muted">Memuatkan aktiviti luar…</p>;

  return (
    <div>
      <div className="card" style={{ borderColor: "rgba(212,169,78,0.4)", background: "rgba(212,169,78,0.06)" }}>
        <h3 style={{ margin: 0, color: "var(--accent, #d4a94e)" }}>📌 Pengangkutan Aktiviti / Program Luar</h3>
        <p className="small muted" style={{ margin: ".35rem 0 0" }}>
          Bahagian ini diasingkan daripada latihan rasmi. Program luar hanya muncul di sini selepas anda membuka pautan khas program yang dikongsi oleh BKK.
        </p>
      </div>
      {rows.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "1.6rem 1rem" }}>
          <p className="muted small" style={{ margin: 0 }}>
            Tiada aktiviti luar aktif buat masa ini. Jika ada program luar, sila buka pautan khas daripada BKK.
          </p>
        </div>
      ) : (
        rows.map((p) => {
          const [evLbl, evCls] = EVENT[p.status] || [p.status, "muted"];
          return (
            <div className="card" key={p.id}>
              <div className="row">
                <b>{p.name}</b>
                <span className={`badge ${evCls}`}>{evLbl}</span>
              </div>
              {p.destination && <div className="small" style={{ marginTop: ".2rem" }}>🎯 Destinasi: <b>{p.destination}</b></div>}
              <div className="small muted" style={{ marginTop: ".15rem" }}>
                📅 {fmtDate(p.go_date)}{p.return_date !== p.go_date ? ` – ${fmtDate(p.return_date)}` : ""} · Pickup {p.pickup_window}
              </div>
              <div style={{ marginTop: ".6rem" }}>
                <Link to={`/program/${p.id}`} className="btn small" style={{ textDecoration: "none", display: "inline-block" }}>
                  Buka / Urus Tempahan →
                </Link>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export default function ProgramLuar() {
  const { token } = useParams();
  const toast = useToast();
  const [prog, setProg] = useState(null);
  const [qr, setQr] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    api.get(`/program/${token}`)
      .then((d) => {
        setProg(d);
        setErr("");
        if (d.has_qr) api.blobUrl(`/program/${token}/qr`).then(setQr).catch(() => setQr(null));
        else setQr(null);
      })
      .catch((e) => setErr(e.message || "Program tidak dijumpai"));
  };

  useEffect(() => { load(); }, [token]);

  const confirmTransport = async (join) => {
    const dest = prog?.destination || prog?.name || "aktiviti ini";
    if (!join && !confirm(`Adakah anda pasti tidak memerlukan pengangkutan ke ${dest}?`)) return;
    setBusy(true);
    try {
      const d = await api.post(`/program/${token}/confirm`, { join });
      setProg(d);
      toast(join ? "Pengangkutan disahkan ✅" : "Ditandakan tidak memerlukan pengangkutan");
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleBooking = (_day, skip) => confirmTransport(!skip);

  const uploadReceipt = async (paymentId, e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      await api.upload(`/payments/${paymentId}/receipt`, file);
      toast("Resit dimuat naik ✅");
      load();
    } catch (e2) {
      toast(e2.message);
    } finally {
      setBusy(false);
    }
  };

  const setPickupPlace = async (day, dir) => {
    const place = prompt(`Tempat ${DIR[dir].toLowerCase()} anda (cth: Blok / Bus stop / Rumah):`);
    if (place === null) return;
    setBusy(true);
    try {
      await api.put("/bookings/pickup", { training_date: day.training_date, direction: dir, place });
      toast("Tempat dikemas kini ✅");
      load();
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const setPrebetAvail = async (o, available, vehicle_id) => {
    setBusy(true);
    try {
      await api.put("/driver/availability", {
        training_date: o.training_date,
        available,
        vehicle_id: vehicle_id ?? o.vehicle_id ?? null,
      });
      toast(available ? "Disahkan boleh bawa penumpang ✅" : "Ditandakan tak dapat bawa");
      load();
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const tick = async (o, field, val) => {
    setBusy(true);
    try {
      await api.put("/driver/tick", { training_date: o.training_date, [field]: val });
      load();
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (err) return <div className="card"><p className="error">{err}</p></div>;
  if (!prog) return <p className="muted">Memuatkan program luar…</p>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: ".6rem" }}>
        <span className="chip" style={{ background: "rgba(212,169,78,0.18)", color: "var(--accent, #d4a94e)", fontWeight: 700 }}>
          📌 TAB AKTIVITI LUAR (PAUTAN KHAS)
        </span>
        <Link to="/aktiviti-luar" className="small link">Semua Program Saya →</Link>
      </div>
      <section className="card" style={{ borderColor: "var(--accent, #d4a94e)", background: "linear-gradient(135deg, rgba(107,31,31,0.22), rgba(212,169,78,0.08))" }}>
        <div className="small muted" style={{ letterSpacing: ".06em", textTransform: "uppercase", fontWeight: 700, color: "var(--accent)" }}>
          Program / Aktiviti Luar (Asing daripada Latihan Rasmi)
        </div>
        <h2 style={{ margin: ".25rem 0 .4rem" }}>{prog.name}</h2>
        {prog.destination && (
          <p className="small" style={{ margin: ".2rem 0" }}>
            🎯 <b>Destinasi:</b> {prog.destination}
          </p>
        )}
        <p className="small muted" style={{ margin: ".2rem 0" }}>
          📅 Pergi: <b>{fmtDate(prog.go_date)}</b> (pickup {prog.pickup_window})
          {prog.return_date !== prog.go_date ? <> · Balik: <b>{fmtDate(prog.return_date)}</b></> : null} (balik {prog.return_time})
        </p>
        {prog.cutoff_time && (
          <p className="small muted" style={{ margin: ".2rem 0" }}>
            ⏰ Tutup tempahan: <b>{fmtTime(prog.cutoff_time)}</b> · Auto-sah senarai: <b>{fmtTime(prog.auto_finalise_time || "19:00")}</b> (hari aktiviti)
          </p>
        )}
        <p className="small" style={{ margin: ".2rem 0" }}>
          📍 Pergi: {prog.gather_place || (prog.pickup_mode === "kolej" ? "Ambil dari kolej" : "Pilih sendiri")} · Balik:{" "}
          {prog.return_same
            ? (prog.gather_place || (prog.pickup_mode === "kolej" ? "Hantar ke kolej" : "Sama"))
            : (prog.return_place || (prog.pickup_mode === "kolej" ? "Hantar ke kolej" : "Pilih sendiri"))}
        </p>
        <p className="small" style={{ margin: ".3rem 0 0" }}>
          {prog.fee_by_assoc
            ? "🏛️ Yuran pengangkutan ditanggung persatuan"
            : prog.car_price != null
              ? `💰 Yuran ahli: Kereta RM${Math.ceil(Number(prog.car_price) / 4).toFixed(2)} · Motosikal RM${Number(prog.motor_price ?? 3).toFixed(2)}`
              : prog.fee > 0
                ? `💰 Yuran ahli: RM${Number(prog.fee).toFixed(2)} seorang`
                : "🆓 Percuma"}
        </p>
      </section>

      {prog.can_book_pax && (
        <>
          <h3>🎒 Tempahan Penumpang</h3>
          {(prog.days || []).length === 0 ? (
            <div className="card">
              <p className="small" style={{ margin: "0 0 .6rem" }}>
                Adakah anda memerlukan pengangkutan (naik prebet) ke <b>{prog.destination || prog.name}</b>?
              </p>
              {prog.event_status === "cancelled" ? (
                <p className="small muted">Program ini telah dibatalkan.</p>
              ) : prog.has_checkpoint === false ? (
                <div>
                  <p className="small error" style={{ margin: "0 0 .5rem" }}>
                    ⚠️ Sila isi checkpoint (bus stop) anda di Profil terlebih dahulu sebelum memohon pengangkutan.
                  </p>
                  <Link to="/profil" className="btn small" style={{ textDecoration: "none", display: "inline-block" }}>
                    Isi Checkpoint di Profil →
                  </Link>
                </div>
              ) : (
                <div className="actions">
                  <button type="button" className="btn small" disabled={busy} onClick={() => confirmTransport(true)}>
                    ✅ Ya, Sahkan Naik Prebet
                  </button>
                  <button type="button" className="btn small ghost" disabled={busy} onClick={() => confirmTransport(false)}>
                    ❌ Tidak Perlu Pengangkutan
                  </button>
                </div>
              )}
            </div>
          ) : (
            prog.days.map((d) => {
              const skippedAll = d.trips.every((t) => t.status === "skipped" || t.status === "cancelled");
              const [evLbl, evCls] = EVENT[d.event_status] || [d.event_status, "muted"];
              return (
                <section className="card" key={d.training_date}>
                  <div className="row">
                    <b>{fmtDate(d.training_date)}</b>
                    <span className={`badge ${evCls}`}>{evLbl}</span>
                  </div>
                  {d.trips.map((t) => {
                    const dirFixed = t.direction === "going"
                      ? !!prog.gather_place
                      : !!(prog.return_same ? prog.gather_place : prog.return_place);
                    const canChangePlace = prog.pickup_mode !== "kolej" && !dirFixed;
                    return (
                      <div key={t.id} className="row small" style={{ borderTop: "1px solid var(--line)", marginTop: ".35rem", paddingTop: ".35rem" }}>
                        <span>
                          <b>{DIR[t.direction]}</b> · {t.status === "cancelled" ? <span className="muted">Dibatalkan</span> : t.status === "skipped" ? <span className="muted">Tidak naik</span> : <span className="okmsg">Aktif</span>}
                          {t.checkpoint && t.status !== "skipped" && <> · 📍 {t.checkpoint}</>}
                        </span>
                        {!d.closed && t.status !== "cancelled" && t.status !== "skipped" && d.event_status === "open" && canChangePlace && (
                          <button type="button" className="link" onClick={() => setPickupPlace(d, t.direction)}>Tukar tempat</button>
                        )}
                      </div>
                    );
                  })}
                  {d.car && (
                    <div className="note small" style={{ marginTop: ".5rem" }}>
                      🚗 <b>{d.car.name}</b> ({d.car.plate_no}) · {d.car.driver_name}{" "}
                      {d.car.driver_phone && <a href={`tel:${d.car.driver_phone}`}>{d.car.driver_phone}</a>}
                    </div>
                  )}
                  {d.payment && d.payment.due > 0 && !skippedAll && (
                    <div className="note small" style={{ marginTop: ".5rem" }}>
                      <div>
                        💳 Yuran: <b>RM{Number(d.payment.due).toFixed(2)}</b> · <b>{PAY[d.payment.status] || d.payment.status}</b>
                      </div>
                      {!d.payment.can_pay && d.payment.status === "unpaid" && (
                        <div className="muted" style={{ marginTop: ".2rem" }}>Bayaran &amp; QR akan dibuka selepas senarai disahkan oleh BKK.</div>
                      )}
                      {d.payment.can_pay && !prog.fee_by_assoc && (
                        <>
                          {prog.pay_info && (prog.pay_info.pay_bank || prog.pay_info.pay_account_no) && (
                            <div className="small" style={{ marginTop: ".35rem" }}>
                              🏦 {prog.pay_info.pay_bank} · <b>{prog.pay_info.pay_account_no}</b>
                              {prog.pay_info.pay_account_name ? ` (${prog.pay_info.pay_account_name})` : ""}
                            </div>
                          )}
                          {qr ? (
                            <div className="imgframe" style={{ marginTop: ".4rem" }}><img className="qrimg" src={qr} alt="QR bayaran BKK" /></div>
                          ) : (
                            <div className="muted" style={{ marginTop: ".2rem" }}>QR bayaran BKK belum dimuat naik.</div>
                          )}
                          <label className="btn small" style={{ display: "inline-block", marginTop: ".4rem", cursor: "pointer" }}>
                            📤 Upload Resit Bayaran
                            <input type="file" accept="image/*,application/pdf" hidden disabled={busy} onChange={(e) => uploadReceipt(d.payment.id, e)} />
                          </label>
                        </>
                      )}
                    </div>
                  )}
                  {d.event_status === "open" && !d.closed && (
                    <div className="actions" style={{ marginTop: ".5rem" }}>
                      <button
                        type="button"
                        className={`btn small ${skippedAll ? "" : "ghost"}`}
                        disabled={busy || !skippedAll}
                        onClick={() => toggleBooking(d, false)}
                      >
                        ✅ Ya, Sahkan Naik Prebet
                      </button>
                      <button
                        type="button"
                        className={`btn small ${skippedAll ? "ghost" : ""}`}
                        disabled={busy || skippedAll}
                        onClick={() => toggleBooking(d, true)}
                      >
                        ❌ Tidak Perlu Pengangkutan
                      </button>
                    </div>
                  )}
                </section>
              );
            })
          )}
        </>
      )}

      {prog.is_prebet && (
        <>
          <h3>🚗 Tugasan Prebet</h3>
          {(prog.car_price != null || prog.fee > 0) && (
            <p className="small muted" style={{ margin: "-.2rem 0 .6rem" }}>
              {prog.car_price != null
                ? `💰 Bayaran ke prebet: Kereta RM${Number(prog.car_price).toFixed(2)} · Motosikal RM${Number(prog.motor_price ?? 3).toFixed(2)}`
                : `💰 Bayaran ke prebet: RM${Number(prog.fee).toFixed(2)} setiap penumpang`}
            </p>
          )}
          {(prog.prebet_days || []).map((o) => {
            const confirmed = o.available === true;
            const declined = o.available === false;
            return (
              <section className="card" key={o.training_date}>
                <div className="row">
                  <b>{fmtDate(o.training_date)}</b>
                  <span className={`badge ${EVENT[o.event_status]?.[1] || "muted"}`}>{EVENT[o.event_status]?.[0] || o.event_status}</span>
                </div>
                <div className="row" style={{ marginTop: ".4rem" }}>
                  <span>Boleh bawa penumpang?</span>
                  <div className="seg">
                    <button disabled={busy || o.deadline_passed} className={confirmed ? "on" : ""} onClick={() => setPrebetAvail(o, true)}>Boleh</button>
                    <button disabled={busy || o.deadline_passed} className={declined ? "on bad" : ""} onClick={() => setPrebetAvail(o, false)}>Tak boleh</button>
                  </div>
                </div>
                {(o.vehicles || []).length > 0 && (
                  <label className="small" style={{ display: "block", marginTop: ".4rem" }}>
                    Kenderaan:
                    <select
                      disabled={busy || o.deadline_passed}
                      value={o.vehicle_id || ""}
                      onChange={(e) => setPrebetAvail(o, o.available !== false, e.target.value ? Number(e.target.value) : null)}
                    >
                      {(o.vehicles || []).map((v) => <option key={v.id} value={v.id}>{v.label || v.name}</option>)}
                    </select>
                  </label>
                )}
                {o.pickups?.length > 0 ? (
                  <div style={{ marginTop: ".6rem" }}>
                    <b className="small">Senarai Penumpang ({o.pickups.length}):</b>
                    {o.pickups.map((p, idx) => {
                      const cp = p.checkpoint || "";
                      const col = p.college && !cp.toUpperCase().includes(p.college.toUpperCase()) ? p.college : "";
                      const loc = [col, cp].filter(Boolean).join(" · ") || p.block || "";
                      return (
                        <div key={idx} className="small muted">{idx + 1}. {p.name}{loc ? ` (${loc})` : ""} · {p.directions.map((x) => DIR[x]).join("+")}</div>
                      );
                    })}
                  </div>
                ) : o.event_status === "finalised" && confirmed && (
                  <div className="note small muted" style={{ marginTop: ".6rem" }}>
                    ℹ️ Tiada penumpang yang perlu dibawa untuk kenderaan anda bagi aktiviti ini (penumpang telah disusun ke kenderaan lain).
                  </div>
                )}
                {o.ticks && (
                  <div className="actions" style={{ marginTop: ".5rem" }}>
                    <button className={`btn small ${o.ticks.arrived ? "" : "ghost"}`} disabled={busy} onClick={() => tick(o, "arrived", !o.ticks.arrived)}>
                      {o.ticks.arrived ? "✓ Dah Sampai" : "Tanda Dah Sampai"}
                    </button>
                    <button className={`btn small ${o.ticks.delivered ? "" : "ghost"}`} disabled={busy} onClick={() => tick(o, "delivered", !o.ticks.delivered)}>
                      {o.ticks.delivered ? "✓ Dah Hantar" : "Tanda Dah Hantar"}
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
