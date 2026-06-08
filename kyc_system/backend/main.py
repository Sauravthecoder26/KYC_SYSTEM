from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
from database import execute_query
import os, shutil, uuid
from dotenv import load_dotenv

load_dotenv()

UPLOAD_DIR = os.getenv("UPLOAD_DIR", "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

app = FastAPI(title="KYC Management System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.mount("/static", StaticFiles(directory="../frontend/static"), name="static")

@app.get("/")
def root():
    return FileResponse("../frontend/index.html")

# ─────────────────────────────────────────────
# PYDANTIC MODELS
# ─────────────────────────────────────────────

class CompanyCreate(BaseModel):
    company_name: str
    cin_or_registration_no: Optional[str] = None
    incorporation_date: Optional[str] = None
    contact_email: Optional[str] = None
    contact_phone: Optional[str] = None

class CompanyUpdate(BaseModel):
    company_name: Optional[str] = None
    cin_or_registration_no: Optional[str] = None
    incorporation_date: Optional[str] = None
    contact_email: Optional[str] = None
    contact_phone: Optional[str] = None

class RequirementItem(BaseModel):
    code: str
    is_mandatory: bool = True

class DirectorCreate(BaseModel):
    company_id: str
    director_full_name: str
    father_or_spouse_name: Optional[str] = None
    director_din: str
    din_status: Optional[str] = None
    date_of_birth: Optional[str] = None
    nationality: Optional[str] = None
    gender: Optional[str] = None
    address_line1: Optional[str] = None
    address_line2: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    pincode: Optional[str] = None
    country: Optional[str] = None

class DirectorUpdate(BaseModel):
    director_full_name: Optional[str] = None
    father_or_spouse_name: Optional[str] = None
    director_din: Optional[str] = None
    din_status: Optional[str] = None
    date_of_birth: Optional[str] = None
    nationality: Optional[str] = None
    gender: Optional[str] = None
    address_line1: Optional[str] = None
    address_line2: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    pincode: Optional[str] = None
    country: Optional[str] = None

# ─────────────────────────────────────────────
# HELPER: recompute KYC summary for a director
# ─────────────────────────────────────────────

def recompute_summary(director_id: str):
    """
    Recomputes overall_status and required_missing_cnt for a director.
    Logic:
      - If company has NO requirements configured → status based purely on
        whether at least one document is approved (approved) or not (pending).
      - If company HAS requirements → all mandatory types must have at least
        one approved doc.
    """
    director = execute_query(
        "SELECT company_id FROM directors WHERE director_id=%s",
        (director_id,), fetch="one"
    )
    if not director:
        return

    company_id = str(director["company_id"])

    # Count mandatory requirements for this company
    req_count_row = execute_query(
        "SELECT COUNT(*) AS cnt FROM company_kyc_requirements WHERE company_id=%s AND is_mandatory=TRUE",
        (company_id,), fetch="one"
    )
    req_count = req_count_row["cnt"]

    if req_count == 0:
        # No requirements configured — approved if at least 1 doc is approved
        approved_any = execute_query(
            "SELECT COUNT(*) AS cnt FROM director_kyc_documents WHERE director_id=%s AND status='approved'",
            (director_id,), fetch="one"
        )
        if approved_any["cnt"] > 0:
            overall_status = "approved"
            missing_count = 0
        else:
            overall_status = "pending"
            missing_count = 0
    else:
        # Count mandatory types that have NO approved doc yet
        missing_row = execute_query(
            """
            SELECT COUNT(*) AS cnt
            FROM company_kyc_requirements cr
            WHERE cr.company_id = %s
              AND cr.is_mandatory = TRUE
              AND NOT EXISTS (
                SELECT 1 FROM director_kyc_documents dkd
                WHERE dkd.director_id = %s
                  AND dkd.document_type_id = cr.document_type_id
                  AND dkd.status = 'approved'
              )
            """,
            (company_id, director_id), fetch="one"
        )
        missing_count = missing_row["cnt"]
        overall_status = "approved" if missing_count == 0 else "pending"

    # Upsert summary row
    existing = execute_query(
        "SELECT director_id FROM director_kyc_summaries WHERE director_id=%s",
        (director_id,), fetch="one"
    )
    if existing:
        execute_query(
            """UPDATE director_kyc_summaries
               SET overall_status=%s, required_missing_cnt=%s, last_evaluated_at=NOW()
               WHERE director_id=%s""",
            (overall_status, missing_count, director_id)
        )
    else:
        execute_query(
            """INSERT INTO director_kyc_summaries (director_id, overall_status, required_missing_cnt, last_evaluated_at)
               VALUES (%s,%s,%s,NOW())""",
            (director_id, overall_status, missing_count)
        )

# ─────────────────────────────────────────────
# COMPANIES
# ─────────────────────────────────────────────

@app.get("/api/companies")
def list_companies():
    rows = execute_query("SELECT * FROM companies ORDER BY created_at DESC", fetch="all")
    return [dict(r) for r in rows]

@app.post("/api/companies")
def create_company(data: CompanyCreate):
    row = execute_query(
        """INSERT INTO companies (company_name, cin_or_registration_no, incorporation_date, contact_email, contact_phone)
           VALUES (%s,%s,%s,%s,%s) RETURNING *""",
        (data.company_name, data.cin_or_registration_no, data.incorporation_date,
         data.contact_email, data.contact_phone),
        fetch="one"
    )
    return dict(row)

@app.get("/api/companies/{company_id}")
def get_company(company_id: str):
    row = execute_query("SELECT * FROM companies WHERE company_id=%s", (company_id,), fetch="one")
    if not row:
        raise HTTPException(404, "Company not found")
    return dict(row)

@app.put("/api/companies/{company_id}")
def update_company(company_id: str, data: CompanyUpdate):
    fields = {k: v for k, v in data.dict().items() if v is not None}
    if not fields:
        raise HTTPException(400, "No fields to update")
    set_clause = ", ".join(f"{k}=%s" for k in fields)
    values = list(fields.values()) + [company_id]
    row = execute_query(
        f"UPDATE companies SET {set_clause} WHERE company_id=%s RETURNING *",
        values, fetch="one"
    )
    if not row:
        raise HTTPException(404, "Company not found")
    return dict(row)

@app.delete("/api/companies/{company_id}")
def delete_company(company_id: str):
    execute_query("DELETE FROM companies WHERE company_id=%s", (company_id,))
    return {"message": "Deleted"}

# ─────────────────────────────────────────────
# KYC REQUIREMENTS
# ─────────────────────────────────────────────

@app.get("/api/companies/{company_id}/requirements")
def get_requirements(company_id: str):
    rows = execute_query(
        """SELECT r.*, t.document_type_code, t.document_type_name
           FROM company_kyc_requirements r
           JOIN kyc_document_types t ON t.document_type_id = r.document_type_id
           WHERE r.company_id=%s ORDER BY r.display_order""",
        (company_id,), fetch="all"
    )
    return [dict(r) for r in rows]

@app.post("/api/companies/{company_id}/requirements")
def set_requirements(company_id: str, requirements: List[RequirementItem]):
    execute_query("DELETE FROM company_kyc_requirements WHERE company_id=%s", (company_id,))
    for i, req in enumerate(requirements):
        execute_query(
            """INSERT INTO company_kyc_requirements (company_id, document_type_id, is_mandatory, display_order)
               VALUES (%s,(SELECT document_type_id FROM kyc_document_types WHERE document_type_code=%s),%s,%s)""",
            (company_id, req.code, req.is_mandatory, i)
        )
    # Recompute summary for all directors of this company after requirements change
    directors = execute_query(
        "SELECT director_id FROM directors WHERE company_id=%s", (company_id,), fetch="all"
    )
    for d in directors:
        recompute_summary(str(d["director_id"]))
    return {"message": "Requirements saved"}

# ─────────────────────────────────────────────
# DIRECTORS
# ─────────────────────────────────────────────

@app.get("/api/companies/{company_id}/directors")
def list_directors(company_id: str):
    rows = execute_query(
        """SELECT d.*, s.overall_status, s.required_missing_cnt
           FROM directors d
           LEFT JOIN director_kyc_summaries s ON s.director_id = d.director_id
           WHERE d.company_id=%s ORDER BY d.created_at DESC""",
        (company_id,), fetch="all"
    )
    return [dict(r) for r in rows]

@app.post("/api/directors")
def create_director(data: DirectorCreate):
    try:
        row = execute_query(
            """INSERT INTO directors (company_id, director_full_name, father_or_spouse_name, director_din,
               din_status, date_of_birth, nationality, gender,
               address_line1, address_line2, city, state, pincode, country)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
            (data.company_id, data.director_full_name, data.father_or_spouse_name, data.director_din,
             data.din_status, data.date_of_birth, data.nationality, data.gender,
             data.address_line1, data.address_line2, data.city, data.state, data.pincode, data.country),
            fetch="one"
        )
        # Initialize summary for new director
        recompute_summary(str(row["director_id"]))
        return dict(row)
    except Exception as e:
        if "uq_directors_company_din" in str(e):
            raise HTTPException(409, "A director with this DIN already exists in this company")
        raise HTTPException(400, str(e))

@app.get("/api/directors/{director_id}")
def get_director(director_id: str):
    row = execute_query(
        """SELECT d.*, s.overall_status, s.required_missing_cnt, s.last_evaluated_at
           FROM directors d
           LEFT JOIN director_kyc_summaries s ON s.director_id = d.director_id
           WHERE d.director_id=%s""",
        (director_id,), fetch="one"
    )
    if not row:
        raise HTTPException(404, "Director not found")
    return dict(row)

@app.put("/api/directors/{director_id}")
def update_director(director_id: str, data: DirectorUpdate):
    fields = {k: v for k, v in data.dict().items() if v is not None}
    if not fields:
        raise HTTPException(400, "No fields to update")
    set_clause = ", ".join(f"{k}=%s" for k in fields)
    values = list(fields.values()) + [director_id]
    row = execute_query(
        f"UPDATE directors SET {set_clause} WHERE director_id=%s RETURNING *",
        values, fetch="one"
    )
    if not row:
        raise HTTPException(404, "Director not found")
    return dict(row)

@app.delete("/api/directors/{director_id}")
def delete_director(director_id: str):
    execute_query("DELETE FROM directors WHERE director_id=%s", (director_id,))
    return {"message": "Deleted"}

# ─────────────────────────────────────────────
# KYC DOCUMENTS
# ─────────────────────────────────────────────

@app.get("/api/directors/{director_id}/documents")
def list_documents(director_id: str):
    rows = execute_query(
        """SELECT d.*, t.document_type_code, t.document_type_name
           FROM director_kyc_documents d
           JOIN kyc_document_types t ON t.document_type_id = d.document_type_id
           WHERE d.director_id=%s ORDER BY d.created_at DESC""",
        (director_id,), fetch="all"
    )
    return [dict(r) for r in rows]

@app.post("/api/directors/{director_id}/documents")
async def upload_document(
    director_id: str,
    document_type_code: str = Form(...),
    document_number: str = Form(None),
    issue_date: str = Form(None),
    expiry_date: str = Form(None),
    file: UploadFile = File(...)
):
    director = execute_query("SELECT * FROM directors WHERE director_id=%s", (director_id,), fetch="one")
    if not director:
        raise HTTPException(404, "Director not found")

    doc_type = execute_query(
        "SELECT * FROM kyc_document_types WHERE document_type_code=%s",
        (document_type_code,), fetch="one"
    )
    if not doc_type:
        raise HTTPException(404, "Document type not found")

    ext = os.path.splitext(file.filename)[1]
    filename = f"{uuid.uuid4()}{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    with open(filepath, "wb") as f:
        shutil.copyfileobj(file.file, f)
    file_size = os.path.getsize(filepath)
    file_url = f"/uploads/{filename}"

    row = execute_query(
        """INSERT INTO director_kyc_documents
           (director_id, document_type_id, document_number, issue_date, expiry_date,
            upload_file_url, uploaded_filename, mime_type, file_size_bytes)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
        (director_id, str(doc_type["document_type_id"]),
         document_number, issue_date or None, expiry_date or None,
         file_url, file.filename, file.content_type, file_size),
        fetch="one"
    )

    execute_query(
        "INSERT INTO director_kyc_audit_logs (director_id, kyc_document_id, action, performed_by) VALUES (%s,%s,%s,%s)",
        (director_id, str(row["kyc_document_id"]), "submitted", "system")
    )
    recompute_summary(director_id)
    return dict(row)

@app.put("/api/documents/{doc_id}/status")
def update_doc_status(
    doc_id: str,
    status: str,
    remarks: Optional[str] = None,
    verified_by: str = "admin"
):
    if status not in ("approved", "rejected", "pending"):
        raise HTTPException(400, "Invalid status")

    row = execute_query(
        """UPDATE director_kyc_documents
           SET status=%s, is_verified=%s, verified_by=%s, verified_at=NOW()
           WHERE kyc_document_id=%s RETURNING *""",
        (status, status == "approved", verified_by, doc_id),
        fetch="one"
    )
    if not row:
        raise HTTPException(404, "Document not found")

    execute_query(
        """INSERT INTO director_kyc_audit_logs (director_id, kyc_document_id, action, remarks, performed_by)
           VALUES (%s,%s,%s,%s,%s)""",
        (str(row["director_id"]), doc_id, status, remarks, verified_by)
    )

    # Recompute summary after status change
    recompute_summary(str(row["director_id"]))
    return dict(row)

@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: str):
    doc = execute_query(
        "SELECT * FROM director_kyc_documents WHERE kyc_document_id=%s",
        (doc_id,), fetch="one"
    )
    if not doc:
        raise HTTPException(404, "Document not found")

    director_id = str(doc["director_id"])

    execute_query("DELETE FROM director_kyc_documents WHERE kyc_document_id=%s", (doc_id,))

    # Clean up file
    if doc["upload_file_url"]:
        filepath = doc["upload_file_url"].lstrip("/")
        if os.path.exists(filepath):
            os.remove(filepath)

    # Recompute summary after deletion
    recompute_summary(director_id)
    return {"message": "Deleted"}

# ─────────────────────────────────────────────
# KYC SUMMARY & AUDIT
# ─────────────────────────────────────────────

@app.get("/api/directors/{director_id}/summary")
def get_summary(director_id: str):
    # Always recompute before returning so it's always fresh
    recompute_summary(director_id)

    summary = execute_query(
        "SELECT * FROM director_kyc_summaries WHERE director_id=%s",
        (director_id,), fetch="one"
    )
    if not summary:
        raise HTTPException(404, "Summary not found")

    director = execute_query(
        """SELECT d.*, c.company_name FROM directors d
           JOIN companies c ON c.company_id = d.company_id
           WHERE d.director_id=%s""",
        (director_id,), fetch="one"
    )

    requirements = execute_query(
        """SELECT r.is_mandatory, t.document_type_code, t.document_type_name,
                  (SELECT COUNT(*) FROM director_kyc_documents dkd
                   WHERE dkd.director_id=%s AND dkd.document_type_id=r.document_type_id
                   AND dkd.status='approved') > 0 AS fulfilled
           FROM company_kyc_requirements r
           JOIN kyc_document_types t ON t.document_type_id = r.document_type_id
           WHERE r.company_id=%s ORDER BY r.display_order""",
        (director_id, str(director["company_id"])), fetch="all"
    )

    return {
        "summary": dict(summary),
        "director": dict(director),
        "requirements": [dict(r) for r in requirements]
    }

@app.get("/api/directors/{director_id}/audit")
def get_audit(director_id: str):
    rows = execute_query(
        "SELECT * FROM director_kyc_audit_logs WHERE director_id=%s ORDER BY performed_at DESC",
        (director_id,), fetch="all"
    )
    return [dict(r) for r in rows]

# ─────────────────────────────────────────────
# DOCUMENT TYPES MASTER
# ─────────────────────────────────────────────

@app.get("/api/document-types")
def list_document_types():
    rows = execute_query("SELECT * FROM kyc_document_types ORDER BY document_type_name", fetch="all")
    return [dict(r) for r in rows]

# ─────────────────────────────────────────────
# DASHBOARD STATS
# ─────────────────────────────────────────────

@app.get("/api/stats")
def get_stats():
    companies = execute_query("SELECT COUNT(*) as cnt FROM companies", fetch="one")
    directors = execute_query("SELECT COUNT(*) as cnt FROM directors", fetch="one")
    pending   = execute_query("SELECT COUNT(*) as cnt FROM director_kyc_summaries WHERE overall_status='pending'", fetch="one")
    approved  = execute_query("SELECT COUNT(*) as cnt FROM director_kyc_summaries WHERE overall_status='approved'", fetch="one")
    docs      = execute_query("SELECT COUNT(*) as cnt FROM director_kyc_documents", fetch="one")
    return {
        "companies": companies["cnt"],
        "directors": directors["cnt"],
        "pending":   pending["cnt"],
        "approved":  approved["cnt"],
        "documents": docs["cnt"]
    }