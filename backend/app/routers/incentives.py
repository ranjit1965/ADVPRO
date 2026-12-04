"""MIS › Incentive › Incentive Amount (v62).

MIS, HR, Admin and the Super Admin add, for a month, one row per faculty or lab support person:
No of students, No of referrals, No of goto next certifications, Exam completed before 45 days (numbers),
Amount, and Green Batch. Green Batch opens only when No of students == Exam completed before 45 days (and is
not 0); it starts at the fixed Green Batch value (settings `incentive.greenBatchValue`). Otherwise only the
Amount can be changed. Stored in `incentives` ({id "INC-0001", month, facultyCode, ...}).
"""
import base64
import mimetypes
import uuid
from datetime import datetime, timedelta, timezone
from typing import Literal

from bson import Binary
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, model_validator

from .. import db, mailer, perks
from ..config import settings as app_settings
from ..security import current_user, require_roles

router = APIRouter(prefix="/incentives", tags=["incentive"])
inc_roles = require_roles("MIS", "HR", "ADMIN", "MANAGER")
col = db.db.incentives
MONTH = r"^\d{4}-(0[1-9]|1[0-2])$"
NUMBERS = ("students", "referrals", "nextCertifications", "examBefore45")


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def green_open(r) -> bool:
    """Green Batch can be entered only when every student completed the exam before 45 days."""
    return (r.get("students") or 0) > 0 and r.get("students") == r.get("examBefore45")


class IncentiveIn(BaseModel):
    month: str = Field(pattern=MONTH)
    facultyCode: str = Field(min_length=1, max_length=40)
    students: int = Field(default=0, ge=0, le=100000)
    referrals: int = Field(default=0, ge=0, le=100000)
    nextCertifications: int = Field(default=0, ge=0, le=100000)
    examBefore45: int = Field(default=0, ge=0, le=100000)
    amount: int = Field(default=0, ge=0, le=10_000_000)
    greenBatch: int = Field(default=0, ge=0, le=10_000_000)
    # v66: Main or Support faculty, Wow feedbacks, and the rate (Rs per count) of the four counted fields
    kind: Literal["Main", "Support"] = "Main"
    batchNo: str = Field(default="", max_length=60)  # v87: the batch this incentive is for (from Master > Batch)
    wowFeedbacks: int = Field(default=0, ge=0, le=100000)
    rateWow: int = Field(default=0, ge=0, le=1_000_000)
    wowExtra: int = Field(default=0, ge=0, le=10_000_000)  # v67: extra amount added to the wow feedback amount
    rateReferrals: int = Field(default=0, ge=0, le=1_000_000)
    rateNext: int = Field(default=0, ge=0, le=1_000_000)
    rateExam: int = Field(default=0, ge=0, le=1_000_000)

    @model_validator(mode="after")
    def check(self):
        if self.examBefore45 > self.students:
            raise ValueError("Exam completed before 45 days cannot be more than No of students")
        if self.greenBatch and not green_open(self.model_dump()):
            raise ValueError("Green Batch opens only when No of students = Exam completed before 45 days")
        return self


FIXED_KEYS = ("greenBatchValue", "rateWow", "wowExtra", "rateReferrals", "rateNext", "rateExam")


class SettingsIn(BaseModel):
    """v77: the fixed values. Green Batch as before; the amount of each counted field and the WoW extra amount are
    filled into a new incentive row from here (MIS can still change them on each row)."""
    greenBatchValue: int = Field(ge=0, le=10_000_000)
    rateWow: int = Field(default=0, ge=0, le=1_000_000)
    wowExtra: int = Field(default=0, ge=0, le=10_000_000)
    rateReferrals: int = Field(default=0, ge=0, le=1_000_000)
    rateNext: int = Field(default=0, ge=0, le=1_000_000)
    rateExam: int = Field(default=0, ge=0, le=1_000_000)


def settings_doc() -> dict:
    d = db.db.settings.find_one({"_id": "incentive"}) or {}
    return {**{k: d.get(k, 0) for k in FIXED_KEYS}, "updatedBy": d.get("updatedBy"), "updatedAt": d.get("updatedAt")}


def view(r: dict) -> dict:
    r = {k: v for k, v in r.items() if k != "_id"}
    r["greenOpen"] = green_open(r)
    r.setdefault("kind", "Main")
    r["lines"] = {
        "wow": (r.get("wowFeedbacks") or 0) * (r.get("rateWow") or 0) + (r.get("wowExtra") or 0),
        "referrals": (r.get("referrals") or 0) * (r.get("rateReferrals") or 0),
        "next": (r.get("nextCertifications") or 0) * (r.get("rateNext") or 0),
        "exam": (r.get("examBefore45") or 0) * (r.get("rateExam") or 0),
    }
    r["total"] = perks.total_of(r)
    return r


def _person(code: str) -> dict:
    u = db.users.find_one({"code": code}, {"code": 1, "name": 1, "role": 1})
    if not u:
        raise HTTPException(404, "Faculty not found")
    return u


@router.get("/settings")
def get_settings(_: dict = Depends(inc_roles)):
    return settings_doc()


@router.put("/settings")
def save_settings(body: SettingsIn, me: dict = Depends(require_roles("MIS", "ADMIN", "MANAGER"))):
    db.db.settings.update_one({"_id": "incentive"}, {"$set": {**{k: getattr(body, k) for k in FIXED_KEYS}, "updatedBy": me["name"], "updatedAt": now()}}, upsert=True)
    return settings_doc()


@router.get("")
def list_incentives(month: str = Query(..., pattern=MONTH), _: dict = Depends(inc_roles)):
    return [view(r) for r in col.find({"month": month}).sort("facultyName", 1)]


@router.post("", status_code=201)
def add(body: IncentiveIn, me: dict = Depends(inc_roles)):
    u = _person(body.facultyCode)
    if col.find_one({"month": body.month, "facultyCode": body.facultyCode}):
        raise HTTPException(409, f"{u['name']} already has an incentive row for this month: edit it")
    doc = {**body.model_dump(), "id": f"INC-{db.next_seq('incentives'):04d}", "facultyName": u["name"], "createdBy": me["name"], "createdAt": now()}
    col.insert_one(doc)
    return view(doc)


@router.put("/{rid}")
def edit(rid: str, body: IncentiveIn, me: dict = Depends(inc_roles)):
    u = _person(body.facultyCode)
    other = col.find_one({"month": body.month, "facultyCode": body.facultyCode, "id": {"$ne": rid}})
    if other:
        raise HTTPException(409, f"{u['name']} already has an incentive row for this month")
    res = col.find_one_and_update({"id": rid}, {"$set": {**body.model_dump(), "facultyName": u["name"], "updatedBy": me["name"], "updatedAt": now()}}, return_document=True)
    if not res:
        raise HTTPException(404, "Incentive row not found")
    return view(res)


@router.delete("/{rid}")
def delete(rid: str, _: dict = Depends(require_roles("MIS", "ADMIN", "MANAGER"))):
    if not col.delete_one({"id": rid}).deleted_count:
        raise HTTPException(404, "Incentive row not found")
    return True


# ---------------------------------------------------------------- v66: claims, referred students, resets
claims = db.db.incentive_claims
referrals = db.db.referrals
claim_roles = require_roles("MIS", "ADMIN", "MANAGER")
HR_RESET = require_roles("HR", "ADMIN", "MANAGER")
VIEW_ALL = ("HR", "MIS", "ADMIN", "MANAGER")


def _code(me: dict, code: str | None) -> str:
    return code if code and me["role"] in VIEW_ALL else me["code"]


def _claim_view(c: dict) -> dict:
    return {k: v for k, v in c.items() if k != "_id"}


def notify_emails() -> list[str]:
    """v75: every active Super Admin and MIS person (their official email, else personal email), plus INCENTIVE_NOTIFY_EMAILS."""
    out = [e.strip() for e in (app_settings.incentive_notify_emails or "").split(",") if e.strip()]
    for u in db.users.find({"role": {"$in": ["MANAGER", "MIS"]}, "active": {"$ne": False}}, {"_id": 0, "email": 1, "personalEmail": 1}):
        e = (u.get("email") or u.get("personalEmail") or "").strip()
        if e:
            out.append(e)
    return list(dict.fromkeys(out))


@router.get("/ledger")
def ledger(code: str | None = None, me: dict = Depends(current_user)):
    """Faculty dashboard: Earned, Claimed, balance and the person's claims."""
    code = _code(me, code)
    rows = [_claim_view(c) for c in claims.find({"facultyCode": code}).sort("requestedAt", -1).limit(30)]
    return {**perks.incentive_ledger(code), "claims": rows}


class ClaimIn(BaseModel):
    amount: int = Field(gt=0, le=10_000_000)


@router.post("/claims", status_code=201)
def claim(body: ClaimIn, me: dict = Depends(current_user)):
    code = me["code"]
    led = perks.incentive_ledger(code)
    if body.amount > led["available"]:
        raise HTTPException(422, f"You can claim at most {led['available']} (earned {led['earned']}, claimed {led['claimed']}, waiting {led['pending']})")
    doc = {"id": f"CLM-{db.next_seq('incentive_claims'):04d}", "facultyCode": code, "facultyName": me["name"], "amount": body.amount,
           "status": "Pending", "requestedAt": now()}
    claims.insert_one(dict(doc))
    mail = "sent"
    to = notify_emails()
    if not to:
        mail = "no Super Admin / MIS email found"
    else:
        try:
            mailer.send_mail(to, f"Incentive claim: {me['name']} Rs {body.amount}",
                             f"Hello,\n\n{me['name']} ({code}) has claimed an incentive of Rs {body.amount}.\n\n"
                             "Please open the Dashboard and click Approved or Rejected.\n\nRegards,\nDaily Entry Report")
        except Exception as exc:  # noqa: BLE001
            mail = f"failed: {exc}"
    return {**doc, "mail": mail}


@router.get("/claims")
def list_claims(status: str | None = None, _: dict = Depends(claim_roles)):
    q = {"status": status} if status else {}
    return [_claim_view(c) for c in claims.find(q).sort("requestedAt", -1).limit(200)]


@router.post("/claims/{cid}/{action}")
def decide(cid: str, action: Literal["approve", "reject"], me: dict = Depends(claim_roles)):
    c = claims.find_one({"id": cid})
    if not c:
        raise HTTPException(404, "Claim not found")
    if c["status"] != "Pending":
        raise HTTPException(409, f"Already {c['status'].lower()}")
    if action == "approve":
        led = perks.incentive_ledger(c["facultyCode"])
        if c["amount"] > led["balance"]:
            raise HTTPException(409, f"Only {led['balance']} is left in earned: cannot approve {c['amount']}")
    claims.update_one({"id": cid}, {"$set": {"status": "Approved" if action == "approve" else "Rejected", "decidedBy": me["name"], "decidedAt": now()}})
    return _claim_view(claims.find_one({"id": cid}))


class ReferralIn(BaseModel):
    studentName: str = Field(min_length=1, max_length=100)
    phone: str = Field(pattern=r"^\+?\d{10,15}$")


@router.get("/referrals")
def list_referrals(code: str | None = None, mine: bool = False, me: dict = Depends(current_user)):
    """The faculty sees own referred students; MIS, HR, Admin and Super Admin see all (or one person's)."""
    q: dict = {}
    own = mine or me["role"] not in VIEW_ALL
    if own:
        q["facultyCode"] = me["code"]
    elif code:
        q["facultyCode"] = code
    rows = [_claim_view(r) for r in referrals.find(q).sort("createdAt", -1).limit(500)]
    if code and not own and not mine or own:
        # v67: on a faculty dashboard a verified student shows for 1 hour after the verification, then the record goes
        cut = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
        rows = [r for r in rows if not r.get("verified") or (r.get("verifiedAt") or "") >= cut]
    return rows


@router.post("/referrals", status_code=201)
def add_referral(body: ReferralIn, me: dict = Depends(current_user)):
    doc = {"id": f"REF-{db.next_seq('referrals'):04d}", "facultyCode": me["code"], "facultyName": me["name"],
           "studentName": body.studentName.strip(), "phone": body.phone, "verified": False, "createdAt": now()}
    referrals.insert_one(dict(doc))
    return doc


@router.put("/referrals/{rid}/verify")
def verify_referral(rid: str, verified: bool = True, me: dict = Depends(claim_roles)):
    r = referrals.find_one({"id": rid})
    if not r:
        raise HTTPException(404, "Referral not found")
    referrals.update_one({"id": rid}, {"$set": {"verified": verified, "verifiedBy": me["name"] if verified else None, "verifiedAt": now() if verified else None}})
    return _claim_view(referrals.find_one({"id": rid}))


@router.delete("/referrals/{rid}")
def delete_referral(rid: str, _: dict = Depends(claim_roles)):
    if not referrals.delete_one({"id": rid}).deleted_count:
        raise HTTPException(404, "Referral not found")
    return True


class ResetIn(BaseModel):
    code: str
    keys: list[str] = Field(default_factory=lambda: list(perks.COUNTER_KEYS))


@router.post("/reset")
def reset(body: ResetIn, me: dict = Depends(HR_RESET)):
    """HR, Admin and Super Admin: counters (referred students, students trained, batches) count from zero again."""
    if not db.users.find_one({"code": body.code}):
        raise HTTPException(404, "Employee not found")
    return perks.reset_counters(body.code, body.keys, me["name"], now())


# ---- v87: Incentive Info files (any format), added by MIS / HR, shown to everyone in HR > HR Policy ---------------
# Sent and read in 2 MB parts (Vercel takes about 4.5 MB per request), kept in `incentive_info_files`
# ({_id "<file id>|meta"} and {_id "<file id>|<n>", data}). The file type is detected from the file itself.
INFO_CHUNK = 2 * 1024 * 1024
INFO_MAX = 40 * 1024 * 1024
info_files = db.db.incentive_info_files
info_uploaders = require_roles("MIS", "HR", "ADMIN", "MANAGER")


class InfoStart(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    size: int = Field(gt=0, le=INFO_MAX)


def detect_kind(head: bytes, name: str) -> tuple[str, str]:
    """(kind, mime) from the first bytes, falling back to the file name: image, pdf, ppt, doc, sheet, video, file."""
    ext = name.lower().rsplit(".", 1)[-1] if "." in name else ""
    if head.startswith(b"%PDF"):
        return "pdf", "application/pdf"
    if head.startswith(b"\x89PNG"):
        return "image", "image/png"
    if head.startswith(b"\xff\xd8\xff"):
        return "image", "image/jpeg"
    if head[:4] == b"GIF8":
        return "image", "image/gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image", "image/webp"
    if head.startswith(b"PK"):  # Office Open XML (pptx / docx / xlsx) and other zips: the name tells which
        kind = {"pptx": "ppt", "ppsx": "ppt", "docx": "doc", "xlsx": "sheet"}.get(ext, "file")
        return kind, mimetypes.guess_type(name)[0] or "application/zip"
    if head.startswith(b"\xd0\xcf\x11\xe0"):  # old Office (ppt / doc / xls)
        kind = {"ppt": "ppt", "pps": "ppt", "doc": "doc", "xls": "sheet"}.get(ext, "file")
        return kind, mimetypes.guess_type(name)[0] or "application/octet-stream"
    mime = mimetypes.guess_type(name)[0] or "application/octet-stream"
    kind = "image" if mime.startswith("image/") else "video" if mime.startswith("video/") else "pdf" if mime == "application/pdf" else "file"
    return kind, mime


def info_view(m: dict) -> dict:
    return {k: m.get(k) for k in ("fileId", "name", "size", "parts", "kind", "mime", "uploadedBy", "uploadedAt")}


@router.get("/info")
def info_list(_: dict = Depends(current_user)):
    return [info_view(m) for m in info_files.find({"_id": {"$regex": r"\|meta$"}, "done": True}).sort("uploadedAt", -1)]


@router.post("/info")
def info_start(body: InfoStart, _: dict = Depends(info_uploaders)):
    fid = uuid.uuid4().hex
    parts = -(-body.size // INFO_CHUNK)
    info_files.insert_one({"_id": f"{fid}|meta", "fileId": fid, "name": body.name.strip(), "size": body.size, "parts": parts, "done": False, "createdAt": now()})
    return {"fileId": fid, "chunkSize": INFO_CHUNK, "parts": parts}


@router.put("/info/{fid}/{n}")
async def info_part(fid: str, n: int, request: Request, _: dict = Depends(info_uploaders)):
    meta = info_files.find_one({"_id": f"{fid}|meta"})
    if not meta or not 0 <= n < meta["parts"]:
        raise HTTPException(404, "Upload not found")
    data = await request.body()
    if not data or len(data) > INFO_CHUNK:
        raise HTTPException(422, "Part too big")
    if n == 0:
        kind, mime = detect_kind(data[:16], meta["name"])
        info_files.update_one({"_id": meta["_id"]}, {"$set": {"kind": kind, "mime": mime}})
    info_files.replace_one({"_id": f"{fid}|{n}"}, {"_id": f"{fid}|{n}", "fileId": fid, "n": n, "data": Binary(data)}, upsert=True)
    return {"ok": True}


@router.post("/info/{fid}/finish")
def info_finish(fid: str, me: dict = Depends(info_uploaders)):
    meta = info_files.find_one({"_id": f"{fid}|meta"})
    if not meta:
        raise HTTPException(404, "Upload not found")
    got = info_files.count_documents({"fileId": fid, "n": {"$exists": True}})
    if got != meta["parts"]:
        raise HTTPException(400, f"Upload not complete ({got} of {meta['parts']} parts)")
    info_files.update_one({"_id": meta["_id"]}, {"$set": {"done": True, "uploadedBy": me["name"], "uploadedAt": now()}})
    for m in info_files.find({"_id": {"$regex": r"\|meta$"}, "done": False, "fileId": {"$ne": fid}, "createdAt": {"$lt": (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()}}, {"fileId": 1}):
        info_files.delete_many({"fileId": m["fileId"]})  # unfinished uploads older than an hour
    return info_view(info_files.find_one({"_id": meta["_id"]}))


@router.get("/info/{fid}/{n}")
def info_download(fid: str, n: int, _: dict = Depends(current_user)):
    d = info_files.find_one({"_id": f"{fid}|{n}"})
    if not d:
        raise HTTPException(404, "Part not found")
    return {"n": n, "data": base64.b64encode(bytes(d["data"])).decode()}


@router.delete("/info/{fid}")
def info_delete(fid: str, _: dict = Depends(info_uploaders)):
    if not info_files.find_one({"_id": f"{fid}|meta"}):
        raise HTTPException(404, "File not found")
    info_files.delete_many({"fileId": fid})
    return True
