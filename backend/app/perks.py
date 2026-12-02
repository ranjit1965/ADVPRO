"""v66: week off balance, batch / student counters and the incentive ledger shown on the faculty dashboard.

* Week off (every employee): Monday to Saturday are working days, Sunday is the default holiday. A week
  in which the person has an entry on every working day (an official holiday counts as covered) AND on the
  Sunday adds 1 available week off. Each declared Week off takes 1 away.
* Counters: batches taken and students trained (the "Total Students" of the batches of the faculty, split into
  College and Center by the batch mode), and verified referred students. HR / Admin / Super Admin can reset a
  counter: the figure then counts from zero again (a baseline is stored; week off is never reset).
* Incentive ledger: Earned (sum of the incentive totals MIS saved) - Claimed (approved claims) - Pending.
"""
from datetime import date, timedelta

from . import db

COUNTER_KEYS = ("referred", "students", "batches")


def _iso_dates(rows) -> set[str]:
    return {r["activityDate"] for r in rows}


def week_off(code: str, today: date | None = None) -> dict:
    today = today or date.today()
    days = _iso_dates(db.entries.find({"facultyCode": code}, {"_id": 0, "activityDate": 1}))
    hols = {h["date"] for h in db.db.holidays.find({}, {"_id": 0, "date": 1})}
    earned = 0
    weeks: list[str] = []
    if days:
        first = date.fromisoformat(min(days))
        mon = first - timedelta(days=first.weekday())
        while mon + timedelta(days=6) <= today:
            sunday = (mon + timedelta(days=6)).isoformat()
            ok = sunday in days
            for i in range(6):
                d = (mon + timedelta(days=i)).isoformat()
                if d not in days and d not in hols:
                    ok = False
                    break
            if ok:
                earned += 1
                weeks.append(sunday)
            mon += timedelta(days=7)
    taken = db.db.day_declarations.count_documents({"code": code, "kind": "Week off"})
    leaves = db.db.day_declarations.count_documents({"code": code, "kind": {"$in": ["Leave", "Absent"]}})
    return {"earned": earned, "taken": taken, "available": earned - taken, "leaves": leaves, "weeks": weeks[-10:]}


def _is_college(mode: str) -> bool:
    return "college" in (mode or "").lower()


def raw_counters(code: str) -> dict:
    batches = list(db.db.master_batches.find({"facultyCode": code}, {"_id": 0, "totalStudents": 1, "mode": 1}))
    college = center = 0
    for b in batches:
        try:
            n = int(float(b.get("totalStudents") or 0))
        except (TypeError, ValueError):
            n = 0
        if _is_college(b.get("mode", "")):
            college += n
        else:
            center += n
    return {
        "batches": len(batches),
        "students": college + center,
        "collegeStudents": college,
        "centerStudents": center,
        "referred": db.db.referrals.count_documents({"facultyCode": code, "verified": True}),
    }


def counters(code: str) -> dict:
    raw = raw_counters(code)
    base = {d["key"]: d for d in db.db.counter_baselines.find({"code": code}, {"_id": 0})}
    out = {k: raw[k] for k in raw}
    for k in COUNTER_KEYS:
        b = (base.get(k) or {}).get("value", 0)
        out[k] = max(0, raw[k] - b)
        out[f"{k}ResetAt"] = (base.get(k) or {}).get("at")
    if "students" in base:  # split follows the same reset: scale down proportionally is meaningless, so reset both
        out["collegeStudents"] = max(0, raw["collegeStudents"] - base["students"].get("college", 0))
        out["centerStudents"] = max(0, raw["centerStudents"] - base["students"].get("center", 0))
    return out


def reset_counters(code: str, keys: list[str], by: str, at: str) -> dict:
    raw = raw_counters(code)
    for k in keys:
        if k not in COUNTER_KEYS:
            continue
        doc = {"code": code, "key": k, "value": raw[k], "at": at, "by": by}
        if k == "students":
            doc.update(college=raw["collegeStudents"], center=raw["centerStudents"])
        db.db.counter_baselines.update_one({"code": code, "key": k}, {"$set": doc}, upsert=True)
    return counters(code)


def incentive_ledger(code: str) -> dict:
    earned = 0
    for r in db.db.incentives.find({"facultyCode": code}):
        earned += total_of(r)
    claimed = pending = 0
    for c in db.db.incentive_claims.find({"facultyCode": code}, {"_id": 0, "amount": 1, "status": 1}):
        if c["status"] == "Approved":
            claimed += c["amount"]
        elif c["status"] == "Pending":
            pending += c["amount"]
    return {"earned": earned, "claimed": claimed, "pending": pending, "balance": earned - claimed, "available": max(0, earned - claimed - pending)}


def total_of(r: dict) -> int:
    g = lambda k: int(r.get(k) or 0)  # noqa: E731
    return (g("wowFeedbacks") * g("rateWow") + g("wowExtra") + g("referrals") * g("rateReferrals") + g("nextCertifications") * g("rateNext")
            + g("examBefore45") * g("rateExam") + g("amount") + g("greenBatch"))
