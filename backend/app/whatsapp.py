"""WhatsApp template messages through the Pinbot partner API (WhatsApp Business, Meta template format).

Settings in backend/.env:
    WA_API_BASE=https://partnersv1.pinbot.ai/v3
    WA_API_KEY=...            (sent as the "apikey" header)
    WA_PHONE_NUMBER_ID=...    (the sending WhatsApp number's id in Pinbot)
    WA_TEMPLATE_NAME=...      (approved template name)
    WA_TEMPLATE_ID=...        (template id in Pinbot, kept for reference)
    WA_TEMPLATE_LANG=en
    WA_NOTIFY_NUMBERS=919xxxxxxxxx,919xxxxxxxxx   (Super Admin and Admin; a 10-digit number gets 91 in front)
    WA_TEMPLATE_PARAMS=employee,code,course,courseId,remarks   (what goes in {{1}}, {{2}} ...)

The default WA_TEMPLATE_PARAMS fits a template with 5 body variables, for example:
    New course request from {{1}} ({{2}}).
    Course: {{3}}
    Suggested Course ID: {{4}}
    Remarks: {{5}}
The list must have exactly as many names as the template has variables (Meta error #132000 otherwise).
A failed WhatsApp message never stops the request: the email is the main channel.
"""
from __future__ import annotations

import json
import logging
import re
import urllib.error
import urllib.request

from .config import settings

log = logging.getLogger("der.whatsapp")


def configured(template: str | None = None) -> bool:
    return bool(settings.wa_api_key and settings.wa_phone_number_id and (template or settings.wa_template_name) and notify_numbers())


def _number(n: str) -> str:
    n = "".join(ch for ch in n if ch.isdigit())
    return f"91{n}" if len(n) == 10 else n  # Indian mobile without country code


def notify_numbers() -> list[str]:
    return [_number(n) for n in settings.wa_notify_numbers.split(",") if n.strip()]


def template_params(values: dict, spec: str | None = None) -> list[str]:
    """The template's body variables, in WA_TEMPLATE_PARAMS (or `spec`) order, from the named values."""
    names = [k.strip() for k in (spec or settings.wa_template_params).split(",") if k.strip()]
    return [str(values.get(k) or "-") for k in names]


def send_template(to: str, params: list[str], template: str | None = None, lang: str | None = None) -> None:
    """Sends the configured template to one number with the given body variables. Raises on failure."""
    url = f"{settings.wa_api_base.rstrip('/')}/{settings.wa_phone_number_id}/messages"
    body = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to,
        "type": "template",
        "template": {
            "name": template or settings.wa_template_name,
            "language": {"code": lang or settings.wa_template_lang or "en"},
            **({"components": [{"type": "body", "parameters": [{"type": "text", "text": (p or "-")[:900]} for p in params]}]} if params else {}),
        },
    }
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json", "apikey": settings.wa_api_key})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            if res.status >= 300:
                raise RuntimeError(f"HTTP {res.status}")
    except urllib.error.HTTPError as e:
        text = e.read()[:600].decode(errors="replace")
        # v67: the approved template has no {{1}} variables (or a different count) than the params sent
        if e.code == 400 and "132000" in text and params:
            m = re.search(r"expected number of params \((\d+)\)", text)
            if m and int(m.group(1)) < len(params):
                return send_template(to, params[: int(m.group(1))], template, lang)
        raise RuntimeError(f"HTTP {e.code}: {text[:300]}") from e


def notify(values: dict, extra_numbers: list[str] | None = None, template: str | None = None, spec: str | None = None, lang: str | None = None) -> dict:
    """Sends the template (the course request one, or `template` with its params `spec`) to every
    WA_NOTIFY_NUMBERS number (and extra_numbers, e.g. a college's managing person).
    Returns {"sent": n, "errors": [...]}, never raises."""
    params = template_params(values, spec)
    if not configured(template):
        return {"sent": 0, "errors": ["WhatsApp is not configured (WA_* settings in backend/.env)"]}
    sent, errors = 0, []
    numbers = list(dict.fromkeys(notify_numbers() + [_number(n) for n in (extra_numbers or []) if n and n.strip()]))
    for n in numbers:
        try:
            send_template(n, params, template, lang)
            sent += 1
        except Exception as exc:  # noqa: BLE001 - keep going with the other numbers
            log.warning("WhatsApp to %s failed: %s", n, exc)
            errors.append(f"{n}: {exc}")
    return {"sent": sent, "errors": errors}
