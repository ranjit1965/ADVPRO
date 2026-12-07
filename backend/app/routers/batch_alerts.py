"""v93: pop-up for the MIS role when a batch has ended (status Completed).
v99: Admin / Super Admin: every Completed batch whose Total Students is still empty (any age), with a box to enter it
(saved with PUT /api/dashboard/batches/{id}/students); it comes back at every sign-in until entered.

GET  /api/batch-alerts        -> batches that ended in the current month and that this MIS user has not closed
                                 (batch no, assigned faculty, start / end dates). Shown again on every page load.
POST /api/batch-alerts/close  -> {ids:[...]} marks them closed for this user only (collection batch_alert_closed).
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends

from .. import batch_status, db
from ..auto_inactive import local_now
from ..security import require_roles

router = APIRouter(prefix="/batch-alerts", tags=["batch-alerts"])
mis_only = require_roles("MIS", "ADMIN", "MANAGER")  # v99: Admin and Super Admin get the pop-up too (with the Total Students box)
closed = db.db.batch_alert_closed


def faculty_name(b: dict, users: dict, external: dict) -> str:
    names = []
    if b.get("facultyCode"):
        names.append(users.get(b["facultyCode"]) or str(b["facultyCode"]))
    if b.get("externalFacultyId"):
        names.append(external.get(b["externalFacultyId"]) or str(b["externalFacultyId"]))
    if b.get("otherFaculty"):
        names.append(str(b["otherFaculty"]))
    return ", ".join(dict.fromkeys(names)) or "-"


@router.get("")
def list_alerts(me: dict = Depends(mis_only)):
    now = local_now()
    batch_status.auto_complete(now)
    if me["role"] != "MIS":
        pend = list(db.db.master_batches.find({"status": "Completed", "totalStudents": {"$in": [None, ""]}}).sort("endDate", -1).limit(200))
        users = {u["code"]: u.get("name", "") for u in db.users.find({}, {"code": 1, "name": 1}) if u.get("code")}
        external = {x["id"]: x.get("name", "") for x in db.db.master_externalFaculty.find({}, {"id": 1, "name": 1}) if x.get("id")}
        return [
            {"id": str(b["_id"]), "batchId": b.get("id"), "batchNo": b.get("batchNo", ""), "faculty": faculty_name(b, users, external),
             "startDate": str(b.get("startDate") or "")[:10], "endDate": str(b.get("endDate") or "")[:10], "needsStudents": True}
            for b in pend
        ]
    since = now.date().replace(day=1).isoformat()  # v102: the batches completed in this calendar month
    rows = list(db.db.master_batches.find({"status": "Completed", "endDate": {"$gte": since, "$lte": now.date().isoformat()}}))
    if not rows:
        return []
    uid = me["userId"]
    done = {d["batchId"] for d in closed.find({"userId": uid, "batchId": {"$in": [str(b["_id"]) for b in rows]}})}
    rows = [b for b in rows if str(b["_id"]) not in done]
    users = {u["code"]: u.get("name", "") for u in db.users.find({}, {"code": 1, "name": 1}) if u.get("code")}
    external = {x["id"]: x.get("name", "") for x in db.db.master_externalFaculty.find({}, {"id": 1, "name": 1}) if x.get("id")}
    out = [
        {
            "id": str(b["_id"]),
            "batchNo": b.get("batchNo", ""),
            "faculty": faculty_name(b, users, external),
            "startDate": str(b.get("startDate") or "")[:10],
            "endDate": str(b.get("endDate") or "")[:10],
        }
        for b in rows
    ]
    return sorted(out, key=lambda x: (x["endDate"], x["batchNo"]), reverse=True)


@router.post("/close")
def close_alerts(body: dict = Body(...), me: dict = Depends(mis_only)):  # MIS (Admin's list is closed by entering the students)
    ids = [str(i) for i in (body.get("ids") or [])][:500]
    for i in ids:
        closed.update_one({"_id": f"{i}|{me['userId']}"}, {"$set": {"batchId": i, "userId": me["userId"], "closedAt": datetime.now(timezone.utc).isoformat()}}, upsert=True)
    return {"closed": len(ids)}
