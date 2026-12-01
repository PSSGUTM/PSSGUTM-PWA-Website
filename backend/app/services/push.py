"""Web Push (VAPID) percuma untuk notifikasi telefon (Android & iOS PWA)."""
import base64
import json
import logging
import os

from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization
from sqlalchemy.orm import Session

from .. import models

log = logging.getLogger("pssgutm.push")


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _get_or_create_vapid(db: Session) -> tuple[str, str]:
    """Ambil kunci VAPID dari env var, atau jana & simpan dalam jadual settings."""
    pub = os.getenv("VAPID_PUBLIC_KEY", "").strip()
    priv = os.getenv("VAPID_PRIVATE_KEY", "").strip()
    if pub and priv:
        return pub, priv

    spub = db.get(models.Setting, "vapid_public_key")
    spriv = db.get(models.Setting, "vapid_private_key")
    if spub and spriv and spub.value and spriv.value:
        return spub.value, spriv.value

    key = ec.generate_private_key(ec.SECP256R1())
    priv_bytes = key.private_numbers().private_value.to_bytes(32, "big")
    pub_bytes = key.public_key().public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )
    pub = _b64url(pub_bytes)
    priv = _b64url(priv_bytes)
    for k, v in (("vapid_public_key", pub), ("vapid_private_key", priv)):
        row = db.get(models.Setting, k)
        if row is None:
            db.add(models.Setting(key=k, value=v))
        else:
            row.value = v
    db.commit()
    return pub, priv


def public_key(db: Session) -> str:
    pub, _ = _get_or_create_vapid(db)
    return pub


def send_push(db: Session, user_id: int | None, title: str, body: str = "", link: str = "/notis") -> int:
    """Hantar Web Push kepada pengguna tertentu (atau semua langganan jika user_id=None)."""
    try:
        from pywebpush import webpush, WebPushException
    except Exception:
        return 0

    q = db.query(models.PushSubscription)
    if user_id is not None:
        q = q.filter_by(user_id=user_id)
    subs = q.all()
    if not subs:
        return 0

    _, priv = _get_or_create_vapid(db)
    subject = os.getenv("VAPID_SUBJECT", "mailto:pssgutm@gmail.com")
    payload = json.dumps({"title": title[:120], "body": body[:240], "url": link or "/notis"})
    sent = 0
    for s in subs:
        try:
            webpush(
                subscription_info={
                    "endpoint": s.endpoint,
                    "keys": {"p256dh": s.p256dh, "auth": s.auth},
                },
                data=payload,
                vapid_private_key=priv,
                vapid_claims={"sub": subject},
                timeout=6,
            )
            sent += 1
        except WebPushException as ex:
            status_code = getattr(getattr(ex, "response", None), "status_code", None)
            if status_code in (404, 410):
                db.delete(s)
            else:
                log.warning("WebPush gagal (%s): %s", status_code, ex)
        except Exception as ex:
            log.warning("WebPush ralat: %s", ex)
    return sent
