"""v112: each HR user's own mail sign-in, so HR mails to faculty go out from the HR mailbox itself.

The Deferred Report, Certification Completed and Performance mails are sent by signing in to the SMTP server
with the HR user's own address (e.g. HR@vectratech.in) and its app password. They are never sent from the
server's SMTP_USER / SMTP_FROM (developer) mail: when the HR who clicks Send has not set up their mail, the
send is refused with a message telling them to set it up.

The app password is stored encrypted (Fernet; key from HR_MAIL_SECRET_KEY, else JWT_SECRET) and is never sent
back to the browser.
"""
import base64
import hashlib
import smtplib
import ssl
from datetime import datetime, timezone

from cryptography.fernet import Fernet, InvalidToken

from . import db, mailer
from .config import settings

col = db.db.hr_mail_accounts  # {_id: userId, email, host, port, starttls, password (encrypted), updatedAt, lastTest}

# Known providers by the domain of a free mail address; a company domain picks its host in the form.
HOSTS = {"gmail.com": ("smtp.gmail.com", 587), "googlemail.com": ("smtp.gmail.com", 587),
         "outlook.com": ("smtp.office365.com", 587), "hotmail.com": ("smtp.office365.com", 587),
         "zoho.com": ("smtp.zoho.com", 587), "zohomail.in": ("smtp.zoho.in", 587)}
# v114: Hostinger (the office domain mail, e.g. HR@vectratech.in) is first and the default for a company domain.
# Hostinger signs in with the mailbox's normal password (port 465 SSL, or 587 STARTTLS); Google / Microsoft
# need an app password. "password" tells the page which one to ask for.
DEFAULT_HOST = "smtp.hostinger.com"
PRESETS = [
    {"label": "Hostinger Mail (office domain mail)", "host": "smtp.hostinger.com", "port": 465, "password": "mailbox"},
    {"label": "Google Workspace / Gmail", "host": "smtp.gmail.com", "port": 587, "password": "app"},
    {"label": "Microsoft 365 / Outlook", "host": "smtp.office365.com", "port": 587, "password": "app"},
    {"label": "Zoho Mail (India)", "host": "smtp.zoho.in", "port": 587, "password": "app"},
    {"label": "Zoho Mail", "host": "smtp.zoho.com", "port": 587, "password": "app"},
]


def default_host(email: str) -> tuple[str, int]:
    """Gmail / Outlook addresses use their own server; any company domain defaults to Hostinger."""
    return HOSTS.get(email.split("@")[-1].lower(), (DEFAULT_HOST, 465))


class HrMailNotSetUp(RuntimeError):
    pass


def _fernet() -> Fernet:
    secret = (settings.hr_mail_secret_key or settings.jwt_secret).encode()
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(b"hr-mail|" + secret).digest()))


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def own_emails(user: dict) -> list[str]:
    """v113: the one address this user sends from, loaded from their own record in Employees: the official
    email (e.g. HR@vectratech.in for HR, the CEO & MD's own mail for the CEO & MD), else the personal email
    when the record has no official one. It cannot be picked or typed."""
    e = mailer.sender_email(user)
    return [e] if e else []


def env_password(email: str) -> str:
    """v115: the mailbox password set by the admin in backend/.env for this address ('' = none)."""
    for item in (settings.hr_mail_passwords or "").split(","):
        addr, sep, pw = item.strip().partition(":")
        if sep and addr.strip().lower() == (email or "").strip().lower() and pw:
            return pw
    return settings.hostinger_mail_password or ""


def public(user: dict | None) -> dict:
    """What the page shows (no password)."""
    if not user:
        return {"ready": False, "emails": [], "presets": PRESETS}
    d = col.find_one({"_id": user["userId"]}) or {}
    emails = own_emails(user)
    by_admin = bool(emails) and bool(env_password(emails[0]))
    ok = by_admin or (bool(d.get("password")) and (d.get("email") or "").lower() in {e.lower() for e in emails})
    dh, dp = default_host(emails[0]) if emails else (DEFAULT_HOST, 465)
    return {"ready": ok, "email": emails[0] if emails else "", "savedEmail": d.get("email") or "", "role": user.get("role"), "host": d.get("host") or dh, "port": d.get("port") or dp,
            "starttls": d.get("starttls", True), "hasPassword": bool(d.get("password")) or by_admin, "configuredByAdmin": by_admin, "updatedAt": d.get("updatedAt"),
            "lastTest": d.get("lastTest"), "emails": emails, "presets": PRESETS}


def account(user: dict | None) -> dict:
    """The HR user's own SMTP sign-in, ready for mailer.send_mail(account=...). Raises HrMailNotSetUp."""
    if not user:
        raise HrMailNotSetUp("Sign in as the HR user to send this mail.")
    d = col.find_one({"_id": user["userId"]}) or {}
    own = own_emails(user)
    admin_pw = env_password(own[0]) if own else ""
    if admin_pw:  # v115: password kept in backend/.env by the admin; host / port from the card, else the default
        host, port = (d["host"], int(d.get("port") or 465)) if d.get("host") else default_host(own[0])
        return {"email": own[0], "host": host, "port": port, "starttls": port != 465, "user": own[0], "password": admin_pw}
    if not d.get("password"):
        raise HrMailNotSetUp("Your HR mail is not set up. Open HR mail sign-in on this page, enter your mailbox password (Hostinger) or app password (Google / Microsoft) and save. "
                             "HR mails are never sent from any other mail.")
    if (d.get("email") or "").lower() not in {e.lower() for e in own_emails(user)}:
        raise HrMailNotSetUp(f"Your HR mail sign-in ({d.get('email')}) is no longer your email in Employees. Set it up again.")
    try:
        password = _fernet().decrypt(d["password"].encode()).decode()
    except InvalidToken as e:
        raise HrMailNotSetUp("Your saved HR mail password cannot be read (the server secret changed). Enter it again.") from e
    return {"email": d["email"], "host": d["host"], "port": int(d.get("port") or 587), "starttls": d.get("starttls", True),
            "user": d["email"], "password": password}


def check_login(acc: dict) -> None:
    """Signs in to the SMTP server once; raises with the server's reason when it refuses."""
    ctx = ssl.create_default_context()
    server = smtplib.SMTP_SSL(acc["host"], acc["port"], timeout=20, context=ctx) if acc["port"] == 465 else smtplib.SMTP(acc["host"], acc["port"], timeout=20)
    with server as s:
        if acc["port"] != 465 and acc.get("starttls", True):
            s.starttls(context=ctx)
        s.login(acc["user"], acc["password"])


def save(user: dict, email: str | None, host: str, port: int, starttls: bool, password: str | None) -> dict:
    own = own_emails(user)  # v113: always the address in the user's own record; anything sent by the page is ignored
    if not own:
        raise ValueError("Your record in Employees has no email. Add your official mail there first.")
    email = own[0]
    if not (host or "").strip():
        host, port = default_host(email)
    host = host.strip()
    starttls = port != 465  # 465 = SSL from the start, any other port = STARTTLS
    old = col.find_one({"_id": user["userId"]}) or {}
    admin_pw = env_password(email)
    if admin_pw:
        password = admin_pw  # v115: set by the admin in backend/.env; nothing to type
    if not password:
        if not old.get("password") or (old.get("email") or "").lower() != email.lower():
            raise ValueError("Enter the password of this mail (Hostinger: the mailbox password; Google / Microsoft: an app password).")
        password = _fernet().decrypt(old["password"].encode()).decode()
    acc = {"email": email, "host": host, "port": port, "starttls": starttls, "user": email, "password": password}
    try:
        check_login(acc)
    except smtplib.SMTPAuthenticationError as e:
        what = "the mailbox password (the one used in Hostinger webmail)" if "hostinger" in host else "an app password (not the normal password)"
        raise ValueError(f"The mail server refused the sign-in for {email}. Check {what}. Server said: {e.smtp_code} {e.smtp_error.decode(errors='ignore') if isinstance(e.smtp_error, bytes) else e.smtp_error}") from e
    except (smtplib.SMTPException, OSError) as e:
        raise ValueError(f"Could not reach {host}:{port}: {e}") from e
    col.update_one({"_id": user["userId"]}, {"$set": {"email": email, "host": host, "port": port, "starttls": starttls,
                                                      "password": "" if admin_pw else _fernet().encrypt(password.encode()).decode(),
                                                      "code": user.get("code"), "updatedAt": _now()}}, upsert=True)
    return public(user)


def send_test(user: dict) -> dict:
    acc = account(user)
    mailer.send_mail([acc["email"]], "Daily Entry Report: HR mail test",
                     "This is a test from Daily Entry Report. HR mails to faculty will be sent from this address.",
                     from_name="HR", account=acc)
    col.update_one({"_id": user["userId"]}, {"$set": {"lastTest": {"at": _now(), "ok": True}}})
    return public(user)


def remove(user: dict) -> dict:
    col.delete_one({"_id": user["userId"]})
    return public(user)
