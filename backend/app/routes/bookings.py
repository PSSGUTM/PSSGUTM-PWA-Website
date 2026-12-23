import os
import secrets
from datetime import date, timedelta

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import config, imaging, models, storage
from ..database import get_db
from ..models import BookingStatus, EventStatus, PaymentStatus
from ..security import get_current_user, rate_limit
from ..services import booking as svc

router = APIRouter(tags=["bookings"])


class FeedbackIn(BaseModel):
    kind: str = Field(default="cadangan", pattern="^(cadangan|masalah|lain)$")
    message: str = Field(min_length=5, max_length=1000)


@router.post("/feedback", status_code=201, dependencies=[Depends(rate_limit(10, 3600))])
def send_feedback(data: FeedbackIn, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Ahli hantar cadangan/aduan. Admin baca dalam Admin > Lagi."""
    db.add(models.Feedback(user_id=user.id, kind=data.kind, message=data.message.strip()))
    db.commit()
    return {"ok": True}


def _bookings_out(db: Session, user: models.User, rows: list[models.Booking],
                  only_activity_group: str | None = None) -> list[dict]:
    points = {p.id: p.name for p in db.query(models.PickupPoint)}
    vehicles = {v.id: v for v in db.query(models.Vehicle)}
    sessions = {s.id: s for s in db.query(models.TrainingSession)}
    venues = {v.id: v for v in db.query(models.Venue)}
    payments = {p.training_date: p for p in db.query(models.Payment).filter_by(user_id=user.id)}

    grouped: dict[date, dict] = {}
    for b in rows:
        s = sessions[b.session_id]
        if only_activity_group is None:
            if s.one_off_date is not None and b.status == BookingStatus.skipped:
                continue
        elif s.activity_group != only_activity_group:
            continue
        ev = svc.event_on(db, b.training_date, b.session_id)
        venue = venues.get(ev.venue_id) if ev and ev.venue_id else None
        g = grouped.setdefault(b.training_date, {
            "training_date": b.training_date.isoformat(), "session_name": s.name,
            "start_time": s.start_time.strftime("%H:%M"), "end_time": s.end_time.strftime("%H:%M"),
            "pickup_window": svc.pickup_window(s), "return_time": svc.fmt12(s.end_time),
            "event_status": ev.status.value if ev else "open",
            "venue": venue.name if venue else None, "trips": [], "payment": None, "car": None,
            "is_activity": s.one_off_date is not None, "trip_only": s.trip_only,
            "destination": getattr(s, "destination", "") or "",
            "past": b.training_date < svc.today_my(),
            "arrive_by": svc.arrive_by(s),
            "closed": svc.member_closed(b.training_date, db, s.activity_group if s.one_off_date is not None else None),
            "cutoff": svc.fmt12(svc._hm(svc.cutoff_str(db, s.activity_group if s.one_off_date is not None else None))),
            "pay_deadline": svc.pay_deadline(b.training_date).isoformat(),
        })
        g["trips"].append({"id": b.id, "direction": b.direction.value, "status": b.status.value,
                           "checkpoint": svc.pickup_label(b, points), "block": user.block or "",
                           "ehailing": bool(b.ehailing and not b.vehicle_id), "ehailing_note": b.ehailing_note or ""})
        v = vehicles.get(b.vehicle_id) if b.vehicle_id else None
        # Butiran kereta & driver hanya dipaparkan selepas senarai disahkan
        if v and b.status == BookingStatus.confirmed and ev and ev.status == EventStatus.finalised:
            drv = db.get(models.User, v.driver_id) if v.driver_id else None
            g["car"] = {"name": v.name, "plate_no": v.plate_no, "vehicle_type": v.vehicle_type.value,
                        "brand": v.brand, "colour": v.colour, "desc": svc.vehicle_desc(v),
                        "driver_name": svc.short(drv) if drv else None, "driver_phone": drv.phone if drv else None}
        pay = payments.get(b.training_date)
        if pay and pay.status != PaymentStatus.void:  # void (cth e-hailing / dibatalkan) tak dipaparkan
            g["payment"] = {"id": pay.id, "amount": pay.amount, "credit_applied": pay.credit_applied,
                            "due": svc.payment_due(pay), "status": pay.status.value,
                            "can_pay": svc.can_pay(db, pay, session_id=b.session_id)}
    return list(grouped.values())


@router.get("/bookings")
def my_bookings(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Trip akan datang untuk latihan rasmi (dan latihan semalam sehingga 11:59 mlm hari ini), dikumpul ikut tarikh."""
    svc.ensure_events(db)
    rows = (db.query(models.Booking)
            .filter(models.Booking.user_id == user.id,
                    models.Booking.training_date >= svc.today_my() - timedelta(days=1))
            .order_by(models.Booking.training_date, models.Booking.direction).all())
    return _bookings_out(db, user, rows, only_activity_group=None)


class SkipIn(BaseModel):
    training_date: date
    skip: bool = True


@router.post("/bookings/skip")
def skip(data: SkipIn, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        changed = svc.set_skip(db, user, data.training_date, data.skip)
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    if changed == 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tiada booking untuk ditukar pada tarikh ini")
    return {"changed": changed, "skipped": data.skip}


@router.get("/payments/me")
def my_payments(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (db.query(models.Payment).filter_by(user_id=user.id)
            .order_by(models.Payment.training_date.desc()).limit(30).all())
    out = []
    for p in rows:
        act = svc.activity_session_on(db, user.id, p.training_date)
        akey = act.activity_group if act else None
        qr_set = db.query(models.Setting).filter_by(key=f"activity_qr:{akey}").first() if akey else None
        out.append({
            "id": p.id, "training_date": p.training_date.isoformat(), "amount": p.amount,
            "due": svc.payment_due(p), "status": p.status.value, "has_receipt": bool(p.receipt_path),
            "deadline": svc.pay_deadline(p.training_date).isoformat(),
            "overdue": svc.now_my() >= svc.pay_deadline(p.training_date),
            "can_pay": svc.can_pay(db, p),
            "is_activity": bool(act),
            "activity_key": akey,
            "activity_name": act.name.removesuffix(" (pergi)") if act else None,
            "has_activity_qr": bool(qr_set and qr_set.value),
        })
    return out


@router.get("/payments/summary")
def payments_summary(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Tab Bayaran: tunggakan ahli (dari RM0), maklumat bayaran persatuan."""
    a = svc.arrears(db, user.id)
    return {**a, "info": read_settings(db), "block_days": config.ARREARS_BLOCK_DAYS,
            "deadline_time": svc.fmt12(svc._hm(config.PAY_DEADLINE_TIME))}


ALLOWED = {"image/jpeg": ".jpg", "image/png": ".png", "application/pdf": ".pdf"}
MAGIC = {".jpg": b"\xff\xd8\xff", ".png": b"\x89PNG", ".pdf": b"%PDF"}


async def save_upload(file: UploadFile, prefix: str = "", images_only: bool = False) -> str:
    ext = ALLOWED.get(file.content_type or "")
    if ext is None or (images_only and ext == ".pdf"):
        raise HTTPException(400, "Hanya gambar JPG atau PNG" if images_only else "Hanya JPG, PNG atau PDF")
    content = await file.read(config.MAX_RECEIPT_BYTES + 1)
    if len(content) > config.MAX_RECEIPT_BYTES:
        raise HTTPException(413, "Fail terlalu besar (maks 5MB)")
    if not content.startswith(MAGIC[ext]):
        raise HTTPException(400, "Kandungan fail tak sepadan dengan jenisnya")
    content, ext = imaging.compress(content, ext, prefix)  # kecilkan gambar (fail asal dikekalkan jika gagal)
    name = f"{prefix}{secrets.token_hex(16)}{ext}"  # nama rawak, bukan nama asal
    storage.put(name, content)
    return name


@router.post("/payments/{payment_id}/receipt")
async def upload_receipt(payment_id: int, file: UploadFile = File(...),
                         user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    pay = db.get(models.Payment, payment_id)
    if pay is None or pay.user_id != user.id:
        raise HTTPException(404, "Bayaran tak jumpa")
    if not svc.can_pay(db, pay):
        raise HTTPException(400, "Bayaran belum dibuka (senarai belum disahkan / kereta belum ditetapkan) atau sudah selesai")
    pay.receipt_path = await save_upload(file)
    pay.status = PaymentStatus.pending
    db.commit()
    return {"status": pay.status.value}


# ---- maklumat bayaran (bank/QR) yang dipaparkan kepada ahli ----
PAY_KEYS = ("pay_bank", "pay_account_no", "pay_account_name", "pay_notes")


def read_settings(db: Session) -> dict:
    vals = {s.key: s.value for s in db.query(models.Setting)}
    out = {k: vals.get(k, "") for k in PAY_KEYS}
    out["has_qr"] = bool(vals.get("pay_qr_file"))
    return out


BRAND_DEFAULTS = {"brand_name": "PSSGUTM", "brand_primary": "#a8322a", "brand_accent": "#d4a94e",
                  "contact_whatsapp": "60192278390", "contact_email": "muhammadamirulaiman0808@gmail.com",
                  "wa_group_link": ""}


def read_branding(db: Session) -> dict:
    bname = db.get(models.Setting, "brand_name")
    if bname is not None and "transport" in (bname.value or "").lower():
        bname.value = "PSSGUTM"
        try:
            db.commit()
        except Exception:
            db.rollback()
    elif bname is None:
        db.merge(models.Setting(key="brand_name", value="PSSGUTM"))
        try:
            db.commit()
        except Exception:
            db.rollback()

    vals = {s.key: s.value for s in db.query(models.Setting)}
    out = {k: (vals.get(k) or dflt) for k, dflt in BRAND_DEFAULTS.items()}
    if "transport" in (out.get("brand_name") or "").lower():
        out["brand_name"] = "PSSGUTM"
    out["has_logo"] = bool(vals.get("brand_logo_file"))
    return out


def _may_see_pay_info(db: Session, user: models.User) -> bool:
    """Bank/QR persatuan hanya dipaparkan selepas BKK sahkan senarai (atau auto) supaya ahli tak bayar awal.
    Admin & bendahari sentiasa boleh."""
    return user.role == models.Role.admin or user.is_treasurer or svc.user_can_pay_any(db, user)


@router.get("/payment-info")
def payment_info(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not _may_see_pay_info(db, user):
        return {**{k: "" for k in PAY_KEYS}, "has_qr": False, "locked": True}
    return {**read_settings(db), "locked": False}


@router.get("/payment-info/qr")
def payment_qr(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not _may_see_pay_info(db, user):
        raise HTTPException(403, "Maklumat bayaran dibuka selepas BKK sahkan senarai")
    s = db.get(models.Setting, "pay_qr_file")
    if not s or not s.value:
        raise HTTPException(404, "Tiada QR")
    return storage.serve(s.value, "Fail QR hilang")


@router.get("/notifications")
def notifications(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    dismissals = db.query(models.NotificationDismissal).filter_by(user_id=user.id).all()
    gone_ids = {d.notification_id for d in dismissals if d.notification_id is not None}
    gone_refs = {d.ref for d in dismissals if d.ref}
    rows = (db.query(models.Notification)
            .filter((models.Notification.user_id == user.id) | (models.Notification.user_id.is_(None)))
            .order_by(models.Notification.created_at.desc()).limit(80).all())
    rows = [
        n for n in rows
        if n.id not in gone_ids and not (n.user_id is None and (n.severity or "info") != "warning" and n.ref and n.ref in gone_refs)
    ][:50]
    today = svc.today_my()
    order = {"warning": 0, "task": 1, "info": 2}
    rows.sort(key=lambda n: (order.get(n.severity, 2), -n.created_at.timestamp()))
    return [{"id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "severity": n.severity or "info",
             "link": n.link or "", "deletable": svc.warning_deletable(db, n, today),
             "unlock_date": svc.warning_unlock_date(db, n).isoformat() if (n.severity or "info") == "warning" else None,
             "read": n.read if n.user_id else False, "created_at": n.created_at.isoformat()} for n in rows]


@router.delete("/notifications/{nid}")
def delete_notification(nid: int, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Padam notifikasi (amaran awal hanya pada tarikh latihan seterusnya; amaran ulangan boleh dipadam terus)."""
    n = db.get(models.Notification, nid)
    if n is None or (n.user_id is not None and n.user_id != user.id):
        raise HTTPException(404, "Tak jumpa")
    if not svc.warning_deletable(db, n):
        d = svc.warning_unlock_date(db, n)
        raise HTTPException(400, f"Amaran ini boleh dipadam pada {d.strftime('%d/%m/%Y')} (tarikh latihan seterusnya)")
    if n.user_id is None:
        if not db.query(models.NotificationDismissal).filter_by(user_id=user.id, notification_id=nid).first():
            db.add(models.NotificationDismissal(user_id=user.id, notification_id=nid, ref=n.ref or ""))
    else:
        if n.ref and not db.query(models.NotificationDismissal).filter_by(user_id=user.id, ref=n.ref).first():
            db.add(models.NotificationDismissal(user_id=user.id, notification_id=None, ref=n.ref))
        db.delete(n)
    db.commit()
    return {"ok": True}


@router.post("/notifications/{nid}/read")
def mark_read(nid: int, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(models.Notification, nid)
    if n is None or n.user_id != user.id:
        raise HTTPException(404, "Tak jumpa")
    n.read = True
    db.commit()
    return {"ok": True}


# ---- Web Push (notifikasi telefon percuma melalui VAPID) ----

class PushSubIn(BaseModel):
    endpoint: str
    keys: dict[str, str]


@router.get("/push/vapid-key")
def push_vapid_key(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    from ..services import push as push_svc
    return {"public_key": push_svc.public_key(db)}


@router.post("/push/subscribe")
def push_subscribe(data: PushSubIn, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    p256dh = (data.keys or {}).get("p256dh", "")
    auth_key = (data.keys or {}).get("auth", "")
    if not data.endpoint or not p256dh or not auth_key:
        raise HTTPException(400, "Data langganan push tidak lengkap")
    existing = db.query(models.PushSubscription).filter_by(endpoint=data.endpoint).first()
    if existing:
        existing.user_id = user.id
        existing.p256dh = p256dh
        existing.auth = auth_key
    else:
        db.add(models.PushSubscription(user_id=user.id, endpoint=data.endpoint, p256dh=p256dh, auth=auth_key))
    db.commit()
    return {"ok": True}


class PushUnsubIn(BaseModel):
    endpoint: str


@router.post("/push/unsubscribe")
def push_unsubscribe(data: PushUnsubIn, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    sub = db.query(models.PushSubscription).filter_by(user_id=user.id, endpoint=data.endpoint).first()
    if sub:
        db.delete(sub)
        db.commit()
    return {"ok": True}


@router.post("/push/test")
def push_test(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    from ..services import push as push_svc
    sent = push_svc.send_push(db, user.id, "PSSGUTM Notifikasi", "Notifikasi telefon berjaya diaktifkan ✅", "/notis")
    db.commit()
    return {"sent": sent}


# ---- Program / Aktiviti Luar (diasingkan daripada latihan rasmi; akses melalui pautan khas) ----

@router.get("/programs")
def list_my_programs(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Senarai aktiviti luar yang ahli pernah buka melalui pautan khas."""
    access_keys = {a.activity_group for a in db.query(models.ActivityAccess).filter_by(user_id=user.id).all()}
    booked_sids = {b.session_id for b in db.query(models.Booking).filter_by(user_id=user.id).all()}
    rows = db.query(models.TrainingSession).filter(models.TrainingSession.one_off_date.is_not(None)).all()
    groups: dict[str, list] = {}
    for s in rows:
        k = s.activity_group or f"s{s.id}"
        groups.setdefault(k, []).append(s)

    today = svc.today_my()
    out = []
    for key, legs in groups.items():
        if key not in access_keys and not any(s.id in booked_sids for s in legs):
            continue
        legs.sort(key=lambda x: x.one_off_date)
        go = next((s for s in legs if s.trip_only in (None, "going")), legs[0])
        ret = next((s for s in legs if s.trip_only in (None, "returning")), legs[-1])
        if ret.one_off_date < today - timedelta(days=1):
            continue
        ev = svc.event_on(db, go.one_off_date, go.id)
        out.append({
            "id": key,
            "name": go.name.removesuffix(" (pergi)"),
            "destination": getattr(go, "destination", "") or "",
            "go_date": go.one_off_date.isoformat(),
            "return_date": ret.one_off_date.isoformat(),
            "pickup_window": svc.pickup_window(go),
            "return_time": svc.fmt12(ret.end_time),
            "fee": float(go.activity_fee or 0.0),
            "fee_by_assoc": bool(go.fee_by_assoc),
            "status": ev.status.value if ev else "open",
        })
    return sorted(out, key=lambda x: x["go_date"])


@router.get("/program/{key}")
def get_program(key: str, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    legs = (db.query(models.TrainingSession)
            .filter(models.TrainingSession.activity_group == key, models.TrainingSession.one_off_date.is_not(None))
            .order_by(models.TrainingSession.one_off_date).all())
    if not legs:
        raise HTTPException(404, "Program luar tidak dijumpai atau pautan tidak sah")

    svc.ensure_events(db)
    # Rekod akses pautan untuk ahli ini (belum menempah sehingga ahli tekan sahkan)
    if not db.query(models.ActivityAccess).filter_by(activity_group=key, user_id=user.id).first():
        db.add(models.ActivityAccess(activity_group=key, user_id=user.id))
        db.commit()

    has_veh = db.query(models.Vehicle).filter_by(driver_id=user.id).first() is not None
    is_prebet = user.role == models.Role.driver or (user.role == models.Role.admin and has_veh)
    can_book_pax = not is_prebet or user.passenger_ok

    go = next((s for s in legs if s.trip_only in (None, "going")), legs[0])
    ret = next((s for s in legs if s.trip_only in (None, "returning")), legs[-1])
    ev = svc.event_on(db, go.one_off_date, go.id)
    rows = (db.query(models.Booking)
            .filter(models.Booking.user_id == user.id,
                    models.Booking.session_id.in_([s.id for s in legs]))
            .order_by(models.Booking.training_date, models.Booking.direction).all())
    days = _bookings_out(db, user, rows, only_activity_group=key) if can_book_pax else []
    prebet_days = svc.prebet_options(db, user, activity_group=key) if is_prebet else []

    return {
        "id": key,
        "name": go.name.removesuffix(" (pergi)"),
        "destination": getattr(go, "destination", "") or "",
        "go_date": go.one_off_date.isoformat(),
        "return_date": ret.one_off_date.isoformat(),
        "pickup_window": svc.pickup_window(go),
        "return_time": svc.fmt12(ret.end_time),
        "gather_place": go.gather_place or "",
        "return_place": go.return_place or "",
        "return_same": bool(go.return_same),
        "pickup_mode": go.pickup_mode or "kedua",
        "fee": float(go.activity_fee or 0.0),
        "car_price": go.car_price,
        "motor_price": go.motor_price,
        "fee_by_assoc": bool(go.fee_by_assoc),
        "has_qr": bool((qr_s := db.query(models.Setting).filter_by(key=f"activity_qr:{key}").first()) and qr_s.value),
        "cutoff_time": svc.cutoff_str(db, key),
        "auto_finalise_time": svc.auto_finalise_str(db, key),
        "event_status": ev.status.value if ev else "open",
        "can_book_pax": can_book_pax,
        "has_checkpoint": bool(user.pickup_point_id or (user.college_other or "").strip()),
        "is_prebet": is_prebet,
        "days": days,
        "prebet_days": prebet_days,
    }


@router.get("/program/{key}/qr")
def program_qr(key: str, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = db.query(models.Setting).filter_by(key=f"activity_qr:{key}").first()
    if not s or not s.value:
        raise HTTPException(404, "QR bayaran aktiviti luar belum dimuat naik")
    path = storage.local_path(s.value)
    if path is None:
        raise HTTPException(404, "Fail QR tiada")
    return FileResponse(path)


class ProgramConfirmIn(BaseModel):
    join: bool


@router.post("/program/{key}/confirm")
def confirm_program(key: str, data: ProgramConfirmIn, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    legs = (db.query(models.TrainingSession)
            .filter(models.TrainingSession.activity_group == key, models.TrainingSession.one_off_date.is_not(None))
            .order_by(models.TrainingSession.one_off_date).all())
    if not legs:
        raise HTTPException(404, "Program luar tidak dijumpai")
    svc.ensure_events(db)
    if not db.query(models.ActivityAccess).filter_by(activity_group=key, user_id=user.id).first():
        db.add(models.ActivityAccess(activity_group=key, user_id=user.id))
    has_veh = db.query(models.Vehicle).filter_by(driver_id=user.id).first() is not None
    is_prebet = user.role == models.Role.driver or (user.role == models.Role.admin and has_veh)
    if is_prebet and not user.passenger_ok:
        raise HTTPException(403, "Prebet sahaja tidak menempah sebagai penumpang")
    if data.join and not (user.pickup_point_id or (user.college_other or "").strip()):
        raise HTTPException(400, "Sila isi checkpoint (bus stop) anda di Profil terlebih dahulu sebelum memohon pengangkutan.")
    for s in legs:
        if svc.member_closed(s.one_off_date, db, key):
            raise HTTPException(400, f"Tempahan ditutup pada {svc.fmt12(svc._hm(svc.cutoff_str(db, key)))} hari aktiviti. Sila hubungi BKK.")
        ev = svc.event_on(db, s.one_off_date, s.id)
        if ev and ev.status == EventStatus.finalised:
            raise HTTPException(400, "Senarai telah disahkan. Sila hubungi BKK jika ada perubahan.")
    if data.join and is_prebet:
        for s in legs:
            av = db.query(models.PrebetAvailability).filter_by(user_id=user.id, training_date=s.one_off_date, available=True).first()
            if av is not None:
                raise HTTPException(400, "Anda sudah sahkan sebagai prebet pada tarikh ini. Tukar status prebet dahulu jika ingin jadi penumpang.")

    target_status = BookingStatus.confirmed if data.join else BookingStatus.skipped
    for s in legs:
        pref = db.query(models.Preference).filter_by(user_id=user.id, session_id=s.id).first()
        if pref is None:
            db.add(models.Preference(user_id=user.id, session_id=s.id, active=data.join))
        else:
            pref.active = data.join
        d = s.one_off_date
        dirs = [models.Direction(s.trip_only)] if s.trip_only else [models.Direction.going, models.Direction.returning]
        for dr in dirs:
            b = db.query(models.Booking).filter_by(user_id=user.id, training_date=d, direction=dr).first()
            if b is None:
                db.add(models.Booking(
                    user_id=user.id, session_id=s.id, training_date=d,
                    direction=dr, status=target_status,
                    pickup_point_id=user.pickup_point_id,
                ))
            else:
                b.session_id = s.id
                b.status = target_status
                if not data.join:
                    b.vehicle_id = None
                    b.seat = None
    db.flush()
    for s in legs:
        svc._sync_payment(db, user, s.one_off_date)
        ev = svc.event_on(db, s.one_off_date, s.id)
        if ev and ev.status != EventStatus.cancelled:
            svc.assign_vehicles(db, ev)
    db.commit()
    return get_program(key, user, db)
