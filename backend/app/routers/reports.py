import calendar
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from .. import db, perks
from ..config import settings
from ..security import current_user, require_roles
from .entries import build_query, with_minutes

FACULTY_IN_LABEL = {"Center": "Center", "Outstation": "College", "Corporate": "Corporate", "WFH": "Work from home"}  # v60

router = APIRouter(tags=["dashboard & reports"])
NON_PERFORMANCE = {"others", "complaint"}  # v108: Raise Complaint time is not activity performance
# v66: performance time = class + self learning + course preparation + faculty development (nothing else)
PERFORMANCE = {"class", "selfLearning", "learning", "facultyDevelopment"}
MONTH = Query(..., pattern=r"^\d{4}-\d{2}$")


def fetch(f: dict) -> list[dict]:
    return [with_minutes(e) for e in db.entries.find(f, {"searchText": 0}).sort([("activityDate", 1), ("timeFrom", 1)])]


def month_range(month: str) -> tuple[str, str]:
    y, m = map(int, month.split("-"))
    return f"{month}-01", f"{month}-{calendar.monthrange(y, m)[1]:02d}"


def hours(minutes: int) -> float:
    return round(minutes / 60, 1)


VIEW_ALL = ("HR", "MIS", "ADMIN", "MANAGER")


ISSUE_FLAG_MINUTES = 60  # issues longer than 1 hour are flagged in the Monthly Report


def issue_rows(rows: list[dict]) -> list[dict]:
    """Entries with "Issue faced? Yes" (any activity), longest first; over1h marks the ones of more than an hour."""
    out = []
    for e in rows:
        d = e.get("details") or {}
        if d.get("issueFaced") != "Yes":
            continue
        try:
            mins = int(d.get("issueMinutes") or 0)
        except (TypeError, ValueError):
            mins = 0
        out.append({
            "id": e["id"], "activityDate": e["activityDate"], "timeFrom": e["timeFrom"], "timeTo": e["timeTo"],
            "facultyCode": e["facultyCode"], "facultyName": e.get("facultyName", ""), "facultyIn": e["facultyIn"],
            "activityType": e["activityType"],
            "place": (e.get("outstation") or {}).get("collegeName") or d.get("collegeName") or FACULTY_IN_LABEL.get(e["facultyIn"], e["facultyIn"]),
            "courseId": d.get("courseId", ""), "batchNo": d.get("batchNo", ""),
            "issueType": d.get("issueType", ""), "issueDetails": d.get("issueDetails", ""), "issueMinutes": mins, "over1h": mins > ISSUE_FLAG_MINUTES,
        })
    return sorted(out, key=lambda r: (-r["issueMinutes"], r["activityDate"]))


def totals(entries: list[dict]) -> dict:
    """Dashboard cards: days with entries, classes, course preparation and Others time."""
    def of(kind):
        rows = [e for e in entries if e["activityType"] == kind]
        return {"count": len(rows), "minutes": sum(e["minutes"] for e in rows)}

    perf = sum(e["minutes"] for e in entries if e["activityType"] in PERFORMANCE)
    return {"days": len({e["activityDate"] for e in entries}), "entries": len(entries), "class": of("class"), "learning": of("learning"), "others": of("others"),
            "selfLearning": of("selfLearning"), "facultyDevelopment": of("facultyDevelopment"), "performance": {"minutes": perf}}


def scoped_code(user: dict, code: str | None) -> str | None:
    """Faculty and staff only see their own figures; HR, Admin and Super Admin can open anyone's."""
    return code if user["role"] in VIEW_ALL else user["code"]


@router.get("/dashboard")
def dashboard(facultyCode: str, month: str | None = Query(None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$"), me: dict = Depends(current_user)):
    facultyCode = scoped_code(me, facultyCode)
    today = date.today()
    t = today.isoformat()
    month_start = today.replace(day=1).isoformat()
    mine = fetch({"facultyCode": facultyCode})
    todays = [e for e in mine if e["activityDate"] == t]
    if month and month != t[:7]:  # v66: HR picks another month: the month cards show that month
        frm, to = month_range(month)
        month_rows = [e for e in mine if frm <= e["activityDate"] <= to]
    else:
        month_rows = [e for e in mine if month_start <= e["activityDate"] <= t]
    month_name = month or t[:7]
    month = month_rows
    with_entries = {e["activityDate"] for e in month}
    missing = missing_days(facultyCode, today.replace(day=1), today - timedelta(days=1), today)
    last7 = []
    for i in range(6, -1, -1):
        iso = (today - timedelta(days=i)).isoformat()
        last7.append({"date": iso, "hours": hours(sum(e["minutes"] for e in mine if e["activityDate"] == iso))})
    by_type: dict[str, int] = {}
    for e in month:
        by_type[e["activityType"]] = by_type.get(e["activityType"], 0) + e["minutes"]
    return {
        "today": t,
        "monthName": month_name,
        "weekOff": perks.week_off(facultyCode),
        "counters": perks.counters(facultyCode),
        "ledger": perks.incentive_ledger(facultyCode),
        # v49 cards: this month and all time
        "month": totals(month),
        "allTime": totals(mine),
        "todayEntries": len(todays),
        "todayMinutes": sum(e["minutes"] for e in todays),
        "totalEntries": len(mine),
        "monthEntries": len(month),
        "monthMinutes": sum(e["minutes"] for e in month if e["activityType"] not in NON_PERFORMANCE),
        "monthTotalMinutes": sum(e["minutes"] for e in month),
        "missingDays": [m["date"] for m in missing],
        "missingInfo": missing,
        "last7": last7,
        "byType": [{"type": k, "hours": hours(v)} for k, v in by_type.items()],
        "todayList": todays,
        "recent": sorted(mine, key=lambda e: e["createdAt"], reverse=True)[:6],
    }


def batch_stats(code: str, month: str) -> dict:
    """v66: batches taken in the month (running any day of it) and the students of those batches."""
    frm, to = month_range(month)
    n = students = 0
    for b in db.db.master_batches.find({"facultyCode": code, "startDate": {"$lte": to}, "endDate": {"$gte": frm}}, {"_id": 0, "totalStudents": 1}):
        n += 1
        try:
            students += int(float(b.get("totalStudents") or 0))
        except (TypeError, ValueError):
            pass
    return {"batches": n, "students": students}


@router.get("/dashboard/batches")
def my_batches(facultyCode: str, me: dict = Depends(current_user)):
    """v66: the faculty's batches (newest first) with their Total Students."""
    code = scoped_code(me, facultyCode)
    return [b for b in db.db.master_batches.find({"facultyCode": code}, {"_id": 0, "id": 1, "batchNo": 1, "courseId": 1, "startDate": 1, "endDate": 1, "status": 1, "mode": 1, "totalStudents": 1}).sort("startDate", -1).limit(100)]


class StudentsIn(BaseModel):
    students: int = Field(ge=0, le=100000)


@router.put("/dashboard/batches/{batch_id}/students")
def set_batch_students(batch_id: str, body: StudentsIn, me: dict = Depends(current_user)):
    """v66: the batch's own faculty (or Admin / Super Admin) enters Total Students once the batch is Completed."""
    b = db.db.master_batches.find_one({"id": batch_id})
    if not b:
        raise HTTPException(404, "Batch not found")
    if me["role"] not in ("ADMIN", "MANAGER"):  # v100: only Admin and the Super Admin store Total Students
        raise HTTPException(403, "Only Admin and the Super Admin can enter the Total Students of a batch")
    if b.get("status") != "Completed":
        raise HTTPException(409, "Total students can be entered once the batch is Completed")
    db.db.master_batches.update_one({"id": batch_id}, {"$set": {"totalStudents": body.students, "updatedBy": me["name"]}})
    return {"id": batch_id, "totalStudents": body.students}


def missing_days(code: str, frm: date, to: date, today: date | None = None) -> list[dict]:
    """v74: days with no entry from `frm` to `to` (never today). Sundays, holidays (Yearly Holidays / H) and days the
    person declared Leave / Week off are not missing. A day can be completed until 12 midnight of the NEXT day
    (deadline); after that it is overdue, and the login becomes inactive on the morning after the deadline."""
    today = today or date.today()
    to = min(to, today - timedelta(days=1))
    if frm > to:
        return []
    hol = {h["_id"] for h in db.db.holidays.find({}, {"_id": 1})} | {h.get("date") for h in db.db.holidays.find({}, {"_id": 0, "date": 1})}
    declared = {d["date"] for d in db.db.day_declarations.find({"code": code}, {"_id": 0, "date": 1})}
    done = {e["activityDate"] for e in db.entries.find({"facultyCode": code, "activityDate": {"$gte": frm.isoformat(), "$lte": to.isoformat()}}, {"_id": 0, "activityDate": 1})}
    out, d = [], frm
    while d <= to:
        iso = d.isoformat()
        if d.weekday() != 6 and iso not in hol and iso not in declared and iso not in done:
            deadline = d + timedelta(days=1)
            out.append({"date": iso, "deadline": deadline.isoformat(), "overdue": deadline < today,
                        "inactiveOn": (d + timedelta(days=4)).isoformat()})  # v85: 72 hours without an entry
        d += timedelta(days=1)
    return out


ATTENDANCE_LABEL = {"W": "Week off", "H": "Holiday", "X": "Leave", "A": "Absent", "C": "Casual leave", "E": "Earned leave", "O": "On duty", "P": "Permission taken", "#": "Report not submitted"}


def attendance_status(code: str, month: str, today: date) -> dict[str, dict]:
    """v89: what the attendance sheet says for each day of the month without an entry: {date: {mark, label}}.
    The marks HR typed in Daily Entry Submission win over the automatic ones (holidays, biometric, declared days)."""
    from .attendance import auto_marks  # noqa: PLC0415
    from .. import holidays as hol  # noqa: PLC0415

    y, m = map(int, month.split("-"))
    marks = dict((auto_marks(month, today).get(code) or {}))
    saved = db.db.staff_attendance.find_one({"_id": f"{code}|{month}"}) or {}
    marks.update({str(k): v for k, v in (saved.get("days") or {}).items() if v})
    names = {d: (h.get("name") or h.get("title") or h.get("description") or "") for d, h in hol.in_month(month).items()}
    out = {}
    for day, mark in marks.items():
        if mark in ("S", ""):
            continue
        iso = f"{y:04d}-{m:02d}-{int(day):02d}"
        label = ATTENDANCE_LABEL.get(mark, mark)
        if mark == "H" and names.get(iso):
            label = f"Holiday: {names[iso]}"
        out[iso] = {"mark": mark, "label": label}
    return out


@router.get("/reports/monthly")
def monthly_report(month: str = MONTH, facultyCode: str | None = None, activityType: str | None = None, facultyIn: str | None = None, me: dict = Depends(current_user)):
    facultyCode = scoped_code(me, facultyCode)
    frm, to = month_range(month)
    rows = fetch(build_query(facultyCode=facultyCode, activityType=activityType, facultyIn=facultyIn, dateFrom=frm, dateTo=to))
    types: dict[str, dict] = {}
    days: dict[str, int] = {}
    for e in rows:
        t = types.setdefault(e["activityType"], {"type": e["activityType"], "entries": 0, "minutes": 0})
        t["entries"] += 1
        t["minutes"] += e["minutes"]
        days[e["activityDate"]] = days.get(e["activityDate"], 0) + e["minutes"]
    perf = [e for e in rows if e["activityType"] in PERFORMANCE]
    others = [e for e in rows if e["activityType"] in NON_PERFORMANCE]
    # Biometric Time In / Out against the day's entries (always all entries of the day, whatever the filters).
    biometric = None
    if facultyCode:
        from .biometric import compare_month  # noqa: PLC0415

        day_rows = rows if not (activityType or facultyIn) else fetch(build_query(facultyCode=facultyCode, dateFrom=frm, dateTo=to))
        biometric = compare_month(facultyCode, month, day_rows)
    today = date.today()
    return {
        "missingInfo": missing_days(facultyCode, date.fromisoformat(frm), date.fromisoformat(to), today) if facultyCode else [],
        "attendance": attendance_status(facultyCode, month, today) if facultyCode else {},
        "biometric": biometric,
        "rows": rows,
        "summary": {
            "entries": len(rows),
            "minutes": sum(e["minutes"] for e in rows),
            "performanceMinutes": sum(e["minutes"] for e in perf),
            "othersEntries": len(others),
            "othersMinutes": sum(e["minutes"] for e in others),
            "selfLearningMinutes": sum(e["minutes"] for e in rows if e["activityType"] == "selfLearning"),
            "outstation": sum(e["facultyIn"] == "Outstation" for e in rows),
            "activeDays": len(days),
        },
        "byType": [{**t, "hours": hours(t["minutes"])} for t in types.values()],
        "byDay": [{"date": d, "hours": hours(m)} for d, m in sorted(days.items())],
        "batchStats": batch_stats(facultyCode, month) if facultyCode else None,
        "issues": issue_rows(rows),
        "issueFlagMinutes": ISSUE_FLAG_MINUTES,
    }


@router.get("/reports/working-hours")
def working_hours(month: str = MONTH, facultyCode: str | None = None, _: dict = Depends(require_roles("HR", "MIS", "ADMIN", "MANAGER"))):
    frm, to = month_range(month)
    # Every employee (faculty, HR, admin, staff, manager) who is active or has entries this month.
    q = {"code": facultyCode} if facultyCode else {}
    out = []
    for f in db.users.find({**q, "role": {"$ne": "MANAGER"}}).sort("name"):  # v75: the Super Admin enters no reports
        lst = fetch(build_query(facultyCode=f["code"], dateFrom=frm, dateTo=to))
        if not f.get("active", True) and not lst:
            continue
        s = lambda pred: sum(e["minutes"] for e in lst if pred(e))  # noqa: E731
        out.append(
            {
                "facultyCode": f["code"],
                "facultyName": f["name"],
                "role": f.get("role", "FACULTY"),
                "days": len({e["activityDate"] for e in lst}),
                "entries": len(lst),
                "classMinutes": s(lambda e: e["activityType"] == "class"),
                "centerMinutes": s(lambda e: e["facultyIn"] == "Center"),
                "outstationMinutes": s(lambda e: e["facultyIn"] == "Outstation"),  # shown as College (v60)
                "corporateMinutes": s(lambda e: e["facultyIn"] == "Corporate"),
                "wfhMinutes": s(lambda e: e["facultyIn"] == "WFH"),
                "performanceMinutes": s(lambda e: e["activityType"] in PERFORMANCE),
                "learningMinutes": s(lambda e: e["activityType"] == "learning"),
                "selfLearningMinutes": s(lambda e: e["activityType"] == "selfLearning"),
                "othersMinutes": s(lambda e: e["activityType"] in NON_PERFORMANCE),
                "totalMinutes": s(lambda e: True),
            }
        )
    return {"rows": out}


# ---- v84: the first faculty to complete a whole month's report -------------------------------------------------
DEFAULT_CHAMPION_TEXT = (
    "Congratulations {name}! You were the first to complete the full {month} report: every working day has its "
    "entry, Leave, Week off or Holiday. Thank you for your discipline!"
)
NO_ENTRY_ROLES = ("HR", "MIS", "ADMIN", "MANAGER")
champion_editors = require_roles("HR", "ADMIN", "MANAGER")  # v107: HR, Admin and Super Admin edit the message


class ChampionTextIn(BaseModel):
    text: str = Field(min_length=5, max_length=500)


def _prev_month(today: date) -> str:
    first = today.replace(day=1)
    last = first - timedelta(days=1)
    return f"{last.year:04d}-{last.month:02d}"


def _completed_at(code: str, month: str, today: date) -> str | None:
    """When the person finished the whole (ended) month: no missing day and at least one entry; the time is the
    latest entry / declaration saved for it. None while the month is not complete."""
    frm, to = month_range(month)
    if date.fromisoformat(to) >= today:
        return None
    if missing_days(code, date.fromisoformat(frm), date.fromisoformat(to), today):
        return None
    stamps = [str(e.get("createdAt") or "") for e in db.entries.find({"facultyCode": code, "activityDate": {"$gte": frm, "$lte": to}}, {"_id": 0, "createdAt": 1})]
    if not stamps:
        return None
    stamps += [str(d.get("at") or "") for d in db.db.day_declarations.find({"code": code, "date": {"$gte": frm, "$lte": to}}, {"_id": 0, "at": 1})]
    return max(s for s in stamps if s) if any(stamps) else None


def _champion_text() -> str:
    doc = db.db.settings.find_one({"_id": "championText"}) or {}
    return doc.get("text") or DEFAULT_CHAMPION_TEXT


@router.get("/reports/champion")
def champion(me: dict = Depends(current_user)):
    """The faculty who first completed last month's full report (stored once). `isMe` is true for that person."""
    today = date.today()
    month = _prev_month(today)
    doc = db.db.month_champions.find_one({"_id": month})
    if not doc and me.get("role") not in NO_ENTRY_ROLES and _completed_at(me["code"], month, today):
        best = None
        for u in db.users.find({"role": {"$nin": list(NO_ENTRY_ROLES)}}, {"_id": 0, "code": 1, "name": 1, "active": 1}):
            if u.get("active", True) is False:
                continue
            at = _completed_at(u["code"], month, today)
            if at and (best is None or at < best[0]):
                best = (at, u)
        if best:
            doc = {"_id": month, "code": best[1]["code"], "name": best[1]["name"], "completedAt": best[0]}
            try:
                db.db.month_champions.insert_one(doc)
            except Exception:  # noqa: BLE001 - another request stored it first
                doc = db.db.month_champions.find_one({"_id": month})
    if not doc:
        return {"month": month, "isMe": False, "name": None, "message": ""}
    label = date.fromisoformat(f"{month}-01").strftime("%B %Y")
    msg = _champion_text().replace("{name}", doc["name"]).replace("{month}", label)
    return {"month": month, "isMe": doc["code"] == me.get("code"), "name": doc["name"], "message": msg}


@router.get("/reports/champion/template")
def champion_template(_: dict = Depends(champion_editors)):
    return {"text": _champion_text(), "default": DEFAULT_CHAMPION_TEXT}


@router.put("/reports/champion/template")
def save_champion_template(body: ChampionTextIn, me: dict = Depends(champion_editors)):
    db.db.settings.update_one({"_id": "championText"}, {"$set": {"text": body.text.strip(), "updatedBy": me["name"]}}, upsert=True)
    return {"text": body.text.strip()}


# ---- v85: HR dashboard "Entry not completed" + WhatsApp reminder ------------------------------------------------
# Template to create in Pinbot / Meta (category Utility, language en, 2 body variables):
#   name: daily_entry_pending
#   body: Hello {{1}}, your daily entry for {{2}} is not completed yet. Please complete it before midnight tomorrow,
#         otherwise your login becomes inactive. - Advpro HR
DEFAULT_PENDING_TEMPLATE = (
    "Hello {{1}}, your daily entry for {{2}} is not completed yet. Please complete it before midnight tomorrow, "
    "otherwise your login becomes inactive. - Advpro HR"
)
pending_viewers = require_roles("HR", "ADMIN", "MANAGER")  # v107: HR, Admin and Super Admin (not MIS)
pending_senders = require_roles("HR", "ADMIN", "MANAGER")


class PendingSendIn(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    date: date


def _is_off_day(code: str, d: date) -> bool:
    iso = d.isoformat()
    if d.weekday() == 6:
        return True
    if db.db.holidays.find_one({"$or": [{"_id": iso}, {"date": iso}]}):
        return True
    return bool(db.db.day_declarations.find_one({"code": code, "date": iso}))


def _sent_info(doc: dict | None) -> dict:
    """v97: when the last reminder went and how many reminders were sent for that day (Send reminder 2, 3 ...)."""
    return {"sentAt": (doc or {}).get("at"), "reminders": int((doc or {}).get("count") or (1 if doc else 0))}


@router.get("/reports/pending-entries")
def pending_entries(date_: date | None = Query(None, alias="date"), _: dict = Depends(pending_viewers)):
    """Without `date`: people whose missed working day ended `pending_reminder_hours` (38) or more hours ago
    (the Send button is for them). With `date`: people with no entry on that date (Send is for the overdue ones only).
    Sundays, holidays and declared Leave / Week off are left out."""
    from .. import auto_inactive  # noqa: PLC0415

    now = auto_inactive.local_now()
    limit = settings.pending_reminder_hours
    users = list(db.users.find({"role": {"$nin": list(NO_ENTRY_ROLES)}}, {"_id": 0, "code": 1, "name": 1, "phone": 1, "active": 1, "role": 1, "createdAt": 1, "reactivatedAt": 1}))
    users = [u for u in users if u.get("active", True) is not False]

    def hours_since(d: date) -> int:  # the day ends at midnight
        return int((now.replace(tzinfo=None) - datetime.combine(d + timedelta(days=1), datetime.min.time())).total_seconds() // 3600)

    def sent_map(keys: list[str]) -> dict:
        return {s["_id"]: s for s in db.db.pending_nudges.find({"_id": {"$in": keys}})}

    rows = []
    if date_:
        iso = date_.isoformat()
        done = {e["facultyCode"] for e in db.entries.find({"activityDate": iso}, {"_id": 0, "facultyCode": 1})}
        sent = sent_map([f"{u['code']}|{iso}" for u in users])
        h = hours_since(date_)
        for u in users:
            if u["code"] in done or _is_off_day(u["code"], date_):
                continue
            rows.append({"code": u["code"], "name": u["name"], "phone": u.get("phone") or "", "days": [iso], "hours": h,
                         "canSend": True, "sendDate": iso, **_sent_info(sent.get(f"{u['code']}|{iso}"))})
    else:
        today = now.date()
        oldest = min(today - timedelta(days=12), today.replace(day=1))  # v94: at least the whole month
        for u in users:
            first = oldest
            for key in ("createdAt", "reactivatedAt"):
                d0 = auto_inactive._local_date(u.get(key))  # noqa: SLF001
                if d0 and d0 + timedelta(days=1) > first:
                    first = d0 + timedelta(days=1)
            missed, d = [], first
            while d < today:
                if not _is_off_day(u["code"], d):  # v94: yesterday too (Send is enabled for every missed day)
                    missed.append(d.isoformat())
                d += timedelta(days=1)
            if not missed:
                continue
            have = {e["activityDate"] for e in db.entries.find({"facultyCode": u["code"], "activityDate": {"$in": missed}}, {"_id": 0, "activityDate": 1})}
            missed = [m for m in missed if m not in have]
            if missed:
                rows.append({"code": u["code"], "name": u["name"], "phone": u.get("phone") or "", "days": missed, "hours": hours_since(date.fromisoformat(missed[0])),
                             "canSend": True, "sendDate": missed[0], "inactiveOn": (date.fromisoformat(missed[0]) + timedelta(days=4)).isoformat()})
        sent = sent_map([f"{r['code']}|{r['sendDate']}" for r in rows])
        for r in rows:
            r.update(_sent_info(sent.get(f"{r['code']}|{r['sendDate']}")))
    rows.sort(key=lambda r: r["name"].lower())
    return {"date": date_.isoformat() if date_ else None, "afterHours": limit, "rows": rows, "template": DEFAULT_PENDING_TEMPLATE,
            "whatsappReady": bool(settings.wa_api_key and settings.wa_phone_number_id and settings.wa_pending_template_name)}


@router.post("/reports/pending-entries/send")
def send_pending_reminder(body: PendingSendIn, me: dict = Depends(pending_senders)):
    from .. import whatsapp  # noqa: PLC0415

    u = db.users.find_one({"code": body.code}, {"_id": 0, "name": 1, "phone": 1, "code": 1})
    if not u:
        raise HTTPException(404, "Person not found")
    if not u.get("phone"):
        raise HTTPException(400, f"{u['name']} has no WhatsApp number. Add it in Master > Employees.")
    if not (settings.wa_api_key and settings.wa_phone_number_id and settings.wa_pending_template_name):
        raise HTTPException(503, "WhatsApp template is not set up: add WA_PENDING_TEMPLATE_NAME and the WA_* keys in backend/.env.")
    label = body.date.strftime("%d/%m/%Y")
    params = whatsapp.template_params({"name": u["name"], "code": u["code"], "date": label}, settings.wa_pending_template_params)
    try:
        whatsapp.send_template(whatsapp._number(u["phone"]), params, settings.wa_pending_template_name, settings.wa_pending_template_lang or None)  # noqa: SLF001
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, f"WhatsApp could not be sent: {exc}") from exc
    at = datetime.now(timezone.utc).isoformat()
    db.db.pending_nudges.update_one({"_id": f"{u['code']}|{body.date.isoformat()}"}, {"$set": {"code": u["code"], "date": body.date.isoformat(), "at": at, "by": me["name"]}, "$inc": {"count": 1}}, upsert=True)
    return {"sent": True, "sentAt": at}
