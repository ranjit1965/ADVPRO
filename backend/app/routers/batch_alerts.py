"""v93: pop-up for the MIS role when a batch has ended (status Completed).

GET  /api/batch-alerts        -> batches that ended in the last ALERT_DAYS days and that this MIS user has not closed
                                 (batch no, assigned faculty, start / end dates). Shown again on every page load.
POST /api/batch-alerts/close  -> {ids:[...]} marks them closed for this user only (collection batch_alert_closed).
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends

from .. import batch_status, db
from ..auto_inactive import local_now
from ..security import require_roles

router = APIRouter(prefix="/batch-alerts", tags=["batch-alerts"])
mis_only = require_roles("MIS")
ALERT_DAYS = 30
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
    since = (now.date() - timedelta(days=ALERT_DAYS)).isoformat()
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
def close_alerts(body: dict = Body(...), me: dict = Depends(mis_only)):
    ids = [str(i) for i in (body.get("ids") or [])][:500]
    for i in ids:
        closed.update_one({"_id": f"{i}|{me['userId']}"}, {"$set": {"batchId": i, "userId": me["userId"], "closedAt": datetime.now(timezone.utc).isoformat()}}, upsert=True)
    return {"closed": len(ids)}
