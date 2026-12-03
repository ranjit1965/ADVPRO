import re
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import db
from ..schemas import Form
from ..security import current_user, require_roles

router = APIRouter(tags=["marks, notifications"])  # Monthly Plan was removed in v48


VIEW_ALL = ("HR", "MIS", "ADMIN", "MANAGER")
EXAMS = ("Internal Test 1", "Internal Test 2", "Model Exam", "Final Practical")
recs = db.db.student_marks_records


class MarkRow(BaseModel):
    studentName: str = Field(min_length=1, max_length=120)
    marksGained: float | None = Field(default=None, ge=0, le=100000)
    absent: bool = False


class MarksIn(BaseModel):
    """v78: marks of one exam, added by batch (batchNo) or by student name (courseId only). Every row keeps the
    student name, the course, the marks gained and the total marks assigned."""
    batchNo: str = Field(default="", max_length=60)
    courseId: str = Field(default="", max_length=40)
    examType: str = Field(min_length=1, max_length=60)
    totalMarks: float = Field(gt=0, le=100000)
    rows: list[MarkRow] = Field(min_length=1, max_length=500)


def _assigned(code: str, batch_no: str) -> bool:
    b = db.db.master_batches.find_one({"batchNo": batch_no}, {"_id": 0, "facultyCode": 1, "otherFaculty": 1})
    if not b:
        return False
    return code in [c for c in [b.get("facultyCode") or "", *re.split(r"[,\s]+", b.get("otherFaculty") or "")] if c]


@router.post("/student-marks", status_code=201)
def save_marks(body: MarksIn, me: dict = Depends(current_user)):
    batch, course = body.batchNo.strip(), body.courseId.strip()
    if batch:
        b = db.db.master_batches.find_one({"batchNo": batch}, {"_id": 0, "courseId": 1})
        if not b:
            raise HTTPException(422, "Unknown batch")
        if me["role"] not in VIEW_ALL and not _assigned(me["code"], batch):
            raise HTTPException(403, "This batch is not assigned to you")
        course = course or (b.get("courseId") or "")
    if not course or not db.courses.find_one({"id": course}):
        raise HTTPException(422, "Choose the course")
    cname = (db.courses.find_one({"id": course}) or {}).get("name", "")
    out = []
    for r in body.rows:
        if not r.absent and r.marksGained is None:
            raise HTTPException(422, f"Enter the marks gained by {r.studentName} or mark absent")
        if not r.absent and r.marksGained > body.totalMarks:
            raise HTTPException(422, f"{r.studentName}: marks gained cannot be more than the total marks")
        out.append({
            "id": f"MRK-{db.next_seq('student_marks_records'):05d}", "batchNo": batch, "courseId": course, "courseName": cname,
            "examType": body.examType, "studentName": r.studentName.strip(), "absent": r.absent,
            "marksGained": None if r.absent else r.marksGained, "totalMarks": body.totalMarks,
            "facultyCode": me["code"], "facultyName": me["name"], "createdAt": datetime.now(timezone.utc).isoformat(),
        })
    recs.insert_many([dict(o) for o in out])
    return {"saved": len(out)}


@router.get("/student-marks")
def list_marks(batchNo: str | None = None, courseId: str | None = None, examType: str | None = None, q: str | None = None, me: dict = Depends(current_user)):
    f: dict = {} if me["role"] in VIEW_ALL else {"facultyCode": me["code"]}
    for k, v in (("batchNo", batchNo), ("courseId", courseId), ("examType", examType)):
        if v:
            f[k] = v
    if q:
        f["studentName"] = {"$regex": re.escape(q), "$options": "i"}
    return list(recs.find(f, {"_id": 0}).sort("createdAt", -1).limit(2000))


@router.delete("/student-marks/{rid}")
def delete_marks(rid: str, me: dict = Depends(current_user)):
    r = recs.find_one({"id": rid})
    if not r:
        raise HTTPException(404, "Record not found")
    if me["role"] not in VIEW_ALL and r["facultyCode"] != me["code"]:
        raise HTTPException(403, "You can delete only your own records")
    recs.delete_one({"id": rid})
    return True


@router.get("/notifications")
def notifications(_: dict = Depends(current_user)):
    return list(db.notifications.find({}, {"_id": 0}).sort("id", -1))
