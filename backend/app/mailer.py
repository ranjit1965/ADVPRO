"""Outgoing email (CEO & MD verification code, course requests, deferred certification report). A real SMTP server is required."""
import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, parseaddr

from .config import settings

log = logging.getLogger("der.mail")


class MailNotConfigured(RuntimeError):
    pass


def emails_of(*values: str | None) -> list[str]:
    """v111: the addresses in the given order, trimmed, blanks dropped, duplicates dropped (case does not matter)."""
    out, seen = [], set()
    for v in values:
        e = (v or "").strip()
        if e and e.lower() not in seen:
            seen.add(e.lower())
            out.append(e)
    return out


def faculty_emails(user: dict | None) -> list[str]:
    """v111: a faculty gets HR mails on both the official email and the personal email in Employees."""
    u = user or {}
    return emails_of(u.get("email"), u.get("personalEmail"))


def sender_email(user: dict | None) -> str:
    """v111: the mail an HR user sends from: the official email in Employees, else the personal (Gmail) email."""
    u = user or {}
    return (emails_of(u.get("email"), u.get("personalEmail")) or [""])[0]


def smtp_configured() -> bool:
    return bool(settings.smtp_host and settings.smtp_from)


def send_mail(to: list[str] | str, subject: str, text: str, reply_to: str | None = None, cc: list[str] | None = None, from_name: str | None = None, from_addr: str | None = None) -> None:
    """Sends a plain-text email through the SMTP server in backend/.env. Raises MailNotConfigured or an SMTP error."""
    if not smtp_configured():
        raise MailNotConfigured("Email is not set up on the server. Fill in SMTP_HOST, SMTP_USER, SMTP_PASSWORD and SMTP_FROM in backend/.env.")
    recipients = emails_of(*([to] if isinstance(to, str) else list(to)))
    cc = [e for e in emails_of(*(cc or [])) if e.lower() not in {r.lower() for r in recipients}]
    if not recipients:
        raise ValueError("No recipient email address")
    msg = EmailMessage()
    msg["Subject"] = subject
    # from_addr (e.g. the HR mail) is the From shown; the envelope sender stays SMTP_FROM, the account the server
    # signs in with. Gmail / Outlook show from_addr only when it is a verified "Send mail as" alias of that account,
    # otherwise they show SMTP_FROM; Reply-To still sends the answers to the HR mail.
    envelope = parseaddr(settings.smtp_from)[1]
    address = from_addr or envelope
    msg["From"] = formataddr((from_name, address)) if from_name else (from_addr or settings.smtp_from)
    msg["To"] = ", ".join(recipients)
    if cc:
        msg["Cc"] = ", ".join(cc)
    if reply_to:
        msg["Reply-To"] = reply_to
    msg.set_content(text)
    ctx = ssl.create_default_context()
    if settings.smtp_port == 465:  # implicit TLS
        server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=20, context=ctx)
    else:
        server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20)
    with server as s:
        if settings.smtp_port != 465 and settings.smtp_starttls:
            s.starttls(context=ctx)
        if settings.smtp_user:
            s.login(settings.smtp_user, settings.smtp_password)
        s.send_message(msg, from_addr=envelope)  # To and Cc both receive it
    log.info("Mail '%s' sent to %s", subject, ", ".join(recipients))


def send_reset_otp(to: str, name: str, code: str) -> None:
    """Emails the 6-digit code for the manager's Forgot password."""
    send_mail(
        to,
        "Daily Entry Report: password reset code",
        f"Hello {name},\n\nYour password reset code is {code}.\n"
        f"It expires in {settings.otp_expire_minutes} minutes.\n\n"
        "If you did not ask to reset your password, ignore this email; your password stays the same.",
    )


def send_otp(to: str, name: str, code: str) -> None:
    """Emails the 6-digit manager sign-up code."""
    send_mail(
        to,
        "Daily Entry Report: CEO & MD account verification code",
        f"Hello {name},\n\nYour verification code is {code}.\n"
        f"It expires in {settings.otp_expire_minutes} minutes.\n\n"
        "If you did not request this, ignore this email.",
    )
