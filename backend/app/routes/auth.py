import hashlib
import os
import re
import secrets
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from .. import config, mailer, models
from ..database import get_db
from ..security import create_token, get_current_user, hash_password, rate_limit, verify_password
from ..services import booking as svc

router = APIRouter(prefix="/auth", tags=["auth"])


def is_admin_email(email: str) -> bool:
    if not email:
        return False
    raw = os.getenv("ADMIN_EMAILS") or os.getenv("ADMIN_EMAIL") or ""
    # Kedua-dua emel persatuan DAN emel peribadi developer dibenarkan sebagai admin
    admins = {"pssgutm@gmail.com", "muhammadamirulaiman0808@gmail.com"} | {e.strip().strip("\"'").lower() for e in raw.split(",") if e.strip()}
    return email.strip().strip("\"'").lower() in admins


def clean_phone(v: str) -> str:
    digits = re.sub(r"[^\d+]", "", v)
    if len(digits) < 9:
        raise ValueError("No. telefon tak sah")
    return digits


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    member_no: str = Field(min_length=3, max_length=30)
    phone: str = Field(min_length=9, max_length=20)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)  # had bcrypt 72 bytes
    gender: models.Gender | None = None
    college_id: int | None = None
    college_code: str | None = None      # cth: KTF (pilihan dalam borang)
    college_other: str | None = Field(default=None, max_length=60)  # 'Lain-lain': tulis nama kolej
    is_driver: bool = False  # daftar sebagai driver (ada kereta): tak tertakluk syarat penumpang
    short_name: str = Field(default="", max_length=40)   # nama pendek (dipaparkan kepada ahli/prebet lain)
    block: str = Field(default="", max_length=40)        # blok / bilik di kolej
    pickup_point_id: int | None = None                   # checkpoint pilihan (jika kolej ada lebih satu)
    study_end: date | None = None

    @field_validator("member_no")
    @classmethod
    def up(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("phone")
    @classmethod
    def ph(cls, v: str) -> str:
        return clean_phone(v)


class LoginIn(BaseModel):
    identifier: str  # no. ahli atau email
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    short_name: str = ""
    block: str = ""
    pickup_point_id: int | None = None
    member_no: str
    phone: str
    email: str
    role: models.Role
    gender: models.Gender | None = None
    college_id: int | None = None
    college_other: str = ""
    credit_balance: float = 0.0
    is_treasurer: bool = False
    passenger_ok: bool = False
    passenger_request: bool = False
    theme: str = "auto"
    gender_request: str = ""
    prebet_request: bool = False
    has_vehicle: bool = False
    avatar: str | None = None
    study_end: date | None = None

    model_config = {"from_attributes": True}


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(rate_limit(10, 3600))])
def register(data: RegisterIn, db: Session = Depends(get_db)):
    # 1. Hanya ahli sah (ada dalam senarai ahli) boleh daftar
    roster = db.query(models.MemberRoster).filter_by(member_no=data.member_no, active=True).first()
    if config.REQUIRE_ROSTER and roster is None:
        if not re.match(config.MEMBER_NO_PATTERN, data.member_no):
            raise HTTPException(400, "Format no. ahli tak sah. Contoh yang betul: SG2627001. "
                                     "Pastikan no. ahli ada dalam senarai ahli sah PSSGUTM.")
        raise HTTPException(400, "No. ahli tiada dalam senarai ahli sah PSSGUTM. Sila hubungi BKK.")

    # 2. Jantina & kolej: senarai ahli didahulukan, kemudian input pendaftar
    # Jantina: pilihan pendaftar didahulukan (fail CSV kadang tersalah). Jika berbeza daripada senarai, senarai dikemas kini
    # dan admin dimaklumkan supaya CSV sumber dibetulkan. Jika pendaftar tak pilih, guna jantina dalam senarai.
    ok_g = (models.Gender.male, models.Gender.female)
    gender = data.gender if data.gender in ok_g else (roster.gender if roster and roster.gender in ok_g else None)
    gender_changed_from = None
    if roster is not None and gender in ok_g:
        if roster.gender in ok_g and roster.gender != gender:
            gender_changed_from = roster.gender
        roster.gender = gender
    col = None
    if data.college_code and data.college_code.strip():
        col = db.query(models.College).filter_by(code=data.college_code.strip().upper()).first()
        if col is None:
            raise HTTPException(400, "Kolej tak dikenali")
    elif data.college_id:
        col = db.get(models.College, data.college_id)
    elif roster and roster.college_id:
        col = db.get(models.College, roster.college_id)
    if roster is not None and col is not None and roster.college_id != col.id:
        roster.college_id = col.id
    other = (data.college_other or "").strip() if col is None else ""

    # Sesi luar yang dibenarkan (atau prebet/driver) BOLEH daftar & masuk, tetapi tidak boleh menempah.
    can_book = svc.year_ok(db, data.member_no)
    if not data.is_driver and can_book:
        if gender not in (models.Gender.male, models.Gender.female):
            raise HTTPException(400, "Sila pilih jantina")
        if col is None and not other:
            raise HTTPException(400, "Sila pilih kolej (atau pilih Lain-lain dan tulis nama kolej)")
        if col is not None and not col.transport_available:
            raise HTTPException(400, f"Pengangkutan tidak disediakan untuk {col.code}")
    elif (data.is_driver or not can_book) and gender not in (models.Gender.male, models.Gender.female):
        raise HTTPException(400, "Sila pilih jantina (perlu untuk susunan tempat duduk)")

    owner = db.query(models.User).filter(models.User.member_no == data.member_no).first()
    if owner is not None:
        # No. ahli sudah dipakai: sekat, maklumkan pemilik dan admin (mungkin tersilap atau cubaan guna no. orang lain)
        svc._notify(db, owner.id, "security", "Seseorang cuba daftar guna no. ahli anda",
                    f"Cubaan daftar dengan no. {owner.member_no} (emel: {data.email.lower()}). Jika bukan anda, maklumkan BKK.",
                    severity="info", link="")
        for a in db.query(models.User).filter_by(role=models.Role.admin, active=True):
            svc._notify(db, a.id, "admin_alert", f"No. ahli berulang: {owner.member_no}",
                        f"{data.name.strip()} ({data.email.lower()}, {data.phone}) cuba daftar guna no. ahli {owner.name}. Disekat.",
                        severity="task", link="/admin?tab=more", ref=f"dupno:{owner.id}:{data.email.lower()}")
        db.commit()
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "No. ahli ini sudah didaftarkan oleh akaun lain. Jika ini no. ahli anda dan anda tak pernah daftar, sila hubungi BKK.")
    if db.query(models.User).filter(models.User.email == data.email.lower()).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Emel ini sudah didaftarkan. Cuba log masuk, atau guna 'Lupa kata laluan'.")

    user = models.User(
        name=data.name.strip(), member_no=data.member_no, phone=data.phone, email=data.email.lower(),
        password_hash=hash_password(data.password),
        role=models.Role.driver if data.is_driver else models.Role.member,  # prebet terus ke bahagian prebet; admin ditetapkan admin
        gender=gender if gender in (models.Gender.male, models.Gender.female) else None,
        college_id=col.id if col else None, college_other=other,
        short_name=data.short_name.strip(), block=data.block.strip(),
    )
    db.add(user)
    db.flush()
    if data.pickup_point_id:
        if data.pickup_point_id not in {p.id for p in svc.points_for(db, user)}:
            db.rollback()
            raise HTTPException(400, "Checkpoint itu tidak untuk kolej/jantina anda")
        user.pickup_point_id = data.pickup_point_id
    if gender_changed_from is not None:
        svc.notify_gender_change(db, user, gender_changed_from, gender, actor=None, how="semasa pendaftaran")
    if data.is_driver:
        svc._notify(db, user.id, "driver", "Lengkapkan profil prebet",
                    "Muat naik gambar lesen dan tarikh tamat di Profil, kemudian daftar kenderaan di tab Kenderaan.",
                    severity="task", link="/profil")
    try:
        from ..models_main import Person
        person = db.query(Person).filter(
            or_(func.lower(Person.email) == user.email.lower(), Person.member_no == user.member_no)
        ).first()
        if person and person.kind == "SG":
            if data.study_end is not None:
                person.study_end = data.study_end
            elif not person.study_end:
                svc._notify(db, user.id, "profile", "Isi tarikh tamat pengajian",
                            "Sila lengkapkan jangkaan tarikh tamat pengajian anda di Profil.",
                            severity="info", link="/profil", ref=f"study_end:{user.id}")
            setattr(user, "study_end", person.study_end)
    except Exception:
        pass
    db.commit()
    db.refresh(user)
    return TokenOut(access_token=create_token(user.id), user=user)


class AlumniRegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=8, max_length=20)
    email: str = Field(default="", max_length=160)
    password: str = Field(default="", max_length=128)
    intake: str = Field(default="", max_length=20)
    member_no: str = Field(default="", max_length=32)
    credential: str | None = None


@router.post("/register-alumni", response_model=TokenOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(rate_limit(10, 3600))])
def register_alumni(data: AlumniRegisterIn, db: Session = Depends(get_db)):
    """Pendaftaran ringkas khas untuk Alumni (SSG)."""
    from ..models_main import Person
    email_clean = data.email.strip().lower()
    if data.credential:
        try:
            from .. import google_auth
            info = google_auth.verify(data.credential)
            email_clean = (info.get("email") or "").strip().lower()
        except Exception as e:
            raise HTTPException(401, f"Pengesahan Google gagal: {e}")
    if not email_clean or "@" not in email_clean:
        raise HTTPException(400, "Sila masukkan emel yang sah")
    if not data.credential and len(data.password) < 8:
        raise HTTPException(400, "Kata laluan mesti sekurang-kurangnya 8 aksara")
    if db.query(models.User).filter(func.lower(models.User.email) == email_clean).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Emel ini sudah didaftarkan. Sila log masuk.")

    phone_clean = re.sub(r"[\s-]", "", data.phone.strip())
    if not re.match(r"^(\+?60|0)1\d{8,9}$", phone_clean):
        raise HTTPException(400, "Format nombor telefon tidak sah (cth: 0123456789)")

    mno = data.member_no.strip().upper()
    if not mno:
        mno = f"SSG-{secrets.token_hex(3).upper()}"
    while db.query(models.User).filter(models.User.member_no == mno).first():
        mno = f"{mno}-{secrets.token_hex(2).upper()}"

    p = db.query(Person).filter(func.lower(Person.email) == email_clean).first()
    intake_clean = re.sub(r"\D", "", data.intake.strip())[:4]
    if p is None:
        p = Person(
            name=data.name.strip().upper(),
            member_no=data.member_no.strip().upper() or mno,
            email=email_clean,
            phone=phone_clean,
            kind="SSG",
            intake=intake_clean or "ALUMNI",
            college="Alumni",
            active=True,
        )
        db.add(p)
        db.flush()

    user = models.User(
        name=data.name.strip(),
        member_no=mno,
        phone=phone_clean,
        email=email_clean,
        password_hash=hash_password(data.password or secrets.token_urlsafe(24)),
        role=models.Role.member,
        college_other="Alumni",
        short_name=data.name.strip().split()[0][:40],
        active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return TokenOut(access_token=create_token(user.id), user=user)


@router.post("/login", response_model=TokenOut, dependencies=[Depends(rate_limit(10, 60))])
def login(data: LoginIn, db: Session = Depends(get_db)):
    ident = data.identifier.strip()
    user = db.query(models.User).filter(
        or_(models.User.member_no == ident.upper(), func.lower(models.User.email) == ident.lower())).first()
    if user is None or not verify_password(data.password, user.password_hash) or not user.active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Maklumat login salah")

    # Jika emel pengguna tersenarai dalam ADMIN_EMAIL / ADMIN_EMAILS, auto-angkat menjadi Admin;
    # selain itu selaraskan ikut jawatan MT / Biro BKK
    from .persatuan import sync_transport_admin
    if sync_transport_admin(db, user):
        db.commit()
        db.refresh(user)

    user.has_vehicle = db.query(models.Vehicle).filter_by(driver_id=user.id).first() is not None
    return TokenOut(access_token=create_token(user.id), user=user)


@router.get("/me", response_model=UserOut)
def me(user: models.User = Depends(get_current_user)):
    return user


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=72)


@router.put("/password", dependencies=[Depends(rate_limit(10, 3600))])
def change_password(data: PasswordIn, user: models.User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(400, "Kata laluan semasa salah")
    user.password_hash = hash_password(data.new_password)
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------ lupa kata laluan

def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _reset_base_url() -> str:
    if config.FRONTEND_URL:
        return config.FRONTEND_URL
    for o in config.CORS_ORIGINS:
        if o and "localhost" not in o:
            return o.rstrip("/")
    return config.CORS_ORIGINS[0].rstrip("/") if config.CORS_ORIGINS else ""


class ForgotIn(BaseModel):
    identifier: str = Field(min_length=3, max_length=120)  # no. ahli atau email


@router.post("/forgot", dependencies=[Depends(rate_limit(5, 900))])
def forgot_password(data: ForgotIn, db: Session = Depends(get_db)):
    """Minta set semula kata laluan. Jawapan SENTIASA sama (tak dedahkan sama ada akaun wujud).
    Ada emel dikonfigurasi: pautan sekali guna dihantar ke emel akaun. Tiada: admin dimaklumkan dan reset manual."""
    ident = data.identifier.strip()
    user = db.query(models.User).filter(
        or_(models.User.member_no == ident.upper(), models.User.email == ident.lower())).first()
    mode = "email" if mailer.configured() else "admin"
    if user is None or not user.active:
        return {"ok": True, "mode": mode}
    sent = False
    if mode == "email":
        token = secrets.token_urlsafe(32)
        db.query(models.PasswordReset).filter_by(user_id=user.id, used=False).update({"used": True})
        db.add(models.PasswordReset(user_id=user.id, token_hash=_hash_token(token),
                                    expires_at=datetime.utcnow() + timedelta(minutes=config.RESET_TOKEN_MINUTES)))
        link = f"{_reset_base_url()}/reset-password?token={token}"
        sent = mailer.send_mail(
            user.email, "Set semula kata laluan PSSGUTM",
            f"Salam {user.name},\n\nKlik pautan ini untuk tetapkan kata laluan baharu "
            f"(sah {config.RESET_TOKEN_MINUTES} minit, sekali guna):\n{link}\n\n"
            "Jika bukan anda yang meminta, abaikan emel ini.")
        db.commit()
    if not sent:
        # Fallback: maklumkan admin (elak spam: satu notifikasi setiap akaun dalam 30 minit)
        title = f"Lupa kata laluan: {user.name} ({user.member_no})"
        since = datetime.utcnow() - timedelta(minutes=30)
        for a in db.query(models.User).filter_by(role=models.Role.admin, active=True):
            dup = db.query(models.Notification).filter(
                models.Notification.user_id == a.id, models.Notification.title == title,
                models.Notification.created_at >= since).first()
            if dup is None:
                svc._notify(db, a.id, "admin_alert", title,
                            f"Tel: {user.phone}. Admin > Lagi > Pengguna > Reset kata laluan, kemudian beri kata laluan sementara.")
        db.commit()
        mode = "admin"
    return {"ok": True, "mode": mode, "email_configured": mailer.configured(),
            "note": ("Emel belum disediakan pada server; permintaan anda dihantar kepada admin." if not mailer.configured() else
                     "Emel tak dapat dihantar buat masa ini; permintaan anda dihantar kepada admin." if mode == "admin" else "")}


class ResetIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=8, max_length=72)


@router.post("/reset", dependencies=[Depends(rate_limit(10, 3600))])
def reset_password(data: ResetIn, db: Session = Depends(get_db)):
    row = db.query(models.PasswordReset).filter_by(token_hash=_hash_token(data.token)).first()
    if row is None or row.used or row.expires_at < datetime.utcnow():
        raise HTTPException(400, "Pautan tak sah atau sudah tamat tempoh. Sila minta pautan baharu.")
    user = db.get(models.User, row.user_id)
    if user is None or not user.active:
        raise HTTPException(400, "Pautan tak sah atau sudah tamat tempoh. Sila minta pautan baharu.")
    user.password_hash = hash_password(data.new_password)
    db.query(models.PasswordReset).filter_by(user_id=user.id, used=False).update({"used": True})
    db.commit()
    return {"ok": True}


@router.get("/forgot/info")
def forgot_info():
    """Frontend tahu cara reset yang tersedia (emel automatik atau melalui admin)."""
    return {"mode": "email" if mailer.configured() else "admin"}


class GoogleIn(BaseModel):
    credential: str = Field(min_length=20)
    # Hanya untuk pendaftaran kali pertama (emel Google belum ada akaun)
    name: str | None = None
    member_no: str | None = None
    phone: str | None = None
    gender: models.Gender | None = None
    college_code: str | None = None
    college_other: str | None = Field(default=None, max_length=60)
    is_driver: bool = False
    short_name: str = Field(default="", max_length=40)
    block: str = Field(default="", max_length=40)
    pickup_point_id: int | None = None
    study_end: date | None = None


@router.get("/formats")
def formats():
    """Format medan untuk borang (dipaparkan sebagai contoh kepada pengguna)."""
    return {"member_no_pattern": config.MEMBER_NO_PATTERN, "member_no_example": "SG2627001"}


@router.get("/google/info")
def google_info():
    return {"client_id": config.GOOGLE_CLIENT_ID}


@router.post("/google", response_model=None, dependencies=[Depends(rate_limit(20, 60))])
def google_login(data: GoogleIn, db: Session = Depends(get_db)):
    """Log masuk dengan Google. Emel padan akaun sedia ada: terus masuk. Emel baru: perlu no. ahli (mesti dalam senarai)."""
    try:
        from .. import google_auth  # import ketika diperlukan: server tak tumbang jika fail ini tertinggal
    except ImportError:
        raise HTTPException(503, "Log masuk Google belum dipasang (fail google_auth.py tiada di server)")
    try:
        info = google_auth.verify(data.credential)
    except google_auth.GoogleAuthError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(e))

    email_clean = (info.get("email") or "").strip().lower()

    # 1. Jika emel Google ini sepadan dengan ADMIN_EMAIL / ADMIN_EMAILS di Render, jadikan/log masuk terus sebagai Admin
    if is_admin_email(email_clean):
        admin_u = db.query(models.User).filter(func.lower(models.User.email) == email_clean).first()
        if not admin_u:
            from ..models_main import Person
            p = db.query(Person).filter(func.lower(Person.email) == email_clean).first()
            mno = p.member_no if p else "ADMIN"
            if db.query(models.User).filter_by(member_no=mno).first():
                existing_admin = db.query(models.User).filter_by(member_no="ADMIN").first()
                if existing_admin and (not existing_admin.email or "contoh.com" in existing_admin.email):
                    existing_admin.email = email_clean
                    existing_admin.role = models.Role.admin
                    existing_admin.active = True
                    db.commit()
                    db.refresh(existing_admin)
                    return TokenOut(access_token=create_token(existing_admin.id), user=existing_admin)
                mno = f"ADM_{secrets.token_hex(3).upper()}"

            name = p.name if p else (info.get("name") or "Admin PSSGUTM")
            col = db.query(models.College).filter_by(code=p.college).first() if (p and p.college) else None
            admin_u = models.User(
                name=name,
                member_no=mno,
                phone=p.phone if (p and p.phone) else "0000000000",
                email=email_clean,
                password_hash=hash_password(secrets.token_urlsafe(24)),
                role=models.Role.admin,
                college_id=col.id if col else None,
                active=True,
            )
            db.add(admin_u)
        else:
            admin_u.role = models.Role.admin
            admin_u.active = True
        db.commit()
        db.refresh(admin_u)
        return TokenOut(access_token=create_token(admin_u.id), user=admin_u)

    # 2. Cari akaun User sedia ada mengikut emel (case-insensitive)
    user = db.query(models.User).filter(func.lower(models.User.email) == email_clean).first()
    if user is not None:
        if not user.active:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Akaun dinyahaktifkan. Hubungi BKK.")
        return TokenOut(access_token=create_token(user.id), user=user)

    # 3. Emel ada dalam senarai ahli/alumni (Person): akaun dicipta terus, tiada borang daftar
    from ..models_main import Person
    person = db.query(Person).filter(func.lower(Person.email) == email_clean, Person.active.is_(True)).first()
    if person is not None and not data.member_no:
        col = db.query(models.College).filter_by(code=person.college).first() if person.college else None
        mno = person.member_no or f"P{person.id}"
        if db.query(models.User).filter(models.User.member_no == mno).first():
            mno = f"{mno}-{person.id}"   # no. SSG tidak unik: jadikan unik untuk akaun log masuk

        gender_val = None
        if person.gender in ("L", "male"):
            gender_val = models.Gender.male
        elif person.gender in ("P", "female"):
            gender_val = models.Gender.female

        user = models.User(
            name=person.name,
            member_no=mno,
            phone=person.phone or "0000000000",
            email=email_clean,
            password_hash=hash_password(secrets.token_urlsafe(24)),
            role=models.Role.member,
            gender=gender_val,
            college_id=col.id if col else None,
            college_other="" if col else person.college,
            block=person.block or "",
            active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return TokenOut(access_token=create_token(user.id), user=user)

    if not data.member_no or not data.phone:
        return {"needs_registration": True, "email": email_clean, "name": info.get("name") or ""}

    try:
        reg = RegisterIn(
            name=(data.name or info.get("name") or "Ahli").strip() or "Ahli",
            member_no=data.member_no,
            phone=data.phone,
            email=email_clean,
            password=secrets.token_urlsafe(24),
            gender=data.gender,
            college_code=data.college_code,
            college_other=data.college_other,
            is_driver=data.is_driver,
            short_name=data.short_name,
            block=data.block,
            pickup_point_id=data.pickup_point_id,
            study_end=data.study_end,
        )
    except ValueError as e:
        raise HTTPException(400, str(e))
    return register(reg, db)
