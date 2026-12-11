# CCE-PGPA Portal — Cloudflare Workers & D1 Platform

**Academic Institution:** Department of Computer and Communication Engineering (CCE), Sri Sairam Engineering College  
**System:** CCE-PGPA Student Performance & General Achievement Management System  
**Frontend (Production):** `https://cce-pgpa.vercel.app` (Next.js)  
**Backend (Production):** `https://cce-pgpa-prod.nitishms007.workers.dev` (Cloudflare Python Worker)  
**Permanent Evidence Storage:** Google Drive (Certificates, Offer Letters, Marksheets & Photos)  
**Permanent Database Engine:** Cloudflare D1 (Structured records, metadata, folder mappings & encrypted OAuth credentials)

---

## 1. Architecture Overview

The CCE-PGPA Portal runs on a serverless edge architecture separating frontend delivery, backend compute, relational metadata storage, and binary evidence storage:

- **Frontend:** Next.js App Router (`frontend/`), supporting Student, Faculty Mentor, HOD, and Admin portals in Light and Dark themes.
- **Compute:** Cloudflare Python Workers (Pyodide WebAssembly runtime) with in-isolate TTL caching (`src/cache_utils.py`) for non-PII catalog and aggregate reads.
- **Database:** Cloudflare D1 (SQLite engine, APAC region) bound as `env.DB`.
- **Authentication:** Firebase Authentication (RS256 ID token verification) exchanged for stateless HS256 Worker session JWTs, with strict server-side role enforcement.
- **Evidence Storage:** Google Drive Cloud Storage via OAuth 2.0 (`drive.file` scope), with Fernet-encrypted refresh tokens stored in D1. All evidence files remain private and are served only through authenticated backend proxy routes.

---

## 2. Configured Cloudflare Resources

| Environment | Worker Name | Worker URL | D1 Database | D1 Database ID |
| :--- | :--- | :--- | :--- | :--- |
| **Production** | `cce-pgpa-prod` | `https://cce-pgpa-prod.nitishms007.workers.dev` | `cce-pgpa-db-prod` | `81a64842-37d3-470b-99cd-63131df95819` |
| **Staging** | `cce-pgpa-staging` | `https://cce-pgpa-staging.nitishms007.workers.dev` | `cce-pgpa-db-staging` | `712c3d22-e6ab-4257-90eb-976626a8511a` |

---

## 3. Directory Layout

```text
cloudflare/
├── src/
│   ├── main.py                      # Worker entrypoint, routing & auth/file handlers
│   ├── dal.py                       # Core D1 Data Access Layer
│   ├── drive.py                     # Google Drive OAuth & folder/file API helpers
│   ├── security.py                  # JWT, PBKDF2, Fernet encryption & Firebase verification
│   ├── cache_utils.py               # In-isolate TTL cache with mutation invalidation
│   ├── grading_engine.py            # PGPA A1/GPA & component rubric calculations
│   ├── point_settings.py            # Configurable component point rules
│   ├── report_generator.py          # Excel (.xlsx) & PDF report generation
│   ├── events_dal.py / events_routes.py
│   ├── notifications_dal.py / notifications_routes.py
│   ├── component_requests_dal.py / component_requests_routes.py
│   ├── templates_dal.py
│   └── firebase_admin_auth.py
├── migrations/
│   ├── 0001_initial_schema.sql
│   ├── 0003_events_and_forms.sql
│   ├── 0004_advanced_events_and_forms.sql
│   ├── 0005_templates_and_notifications.sql
│   ├── 0006_integrated_event_notifications.sql
│   ├── 0007_phase3_events_drive_and_lifecycle.sql
│   ├── 0008_google_forms_settings.sql
│   ├── 0009_component_submission_requests.sql
│   ├── 0010_performance_indexes.sql
│   └── 0011_internship_document_type.sql
├── tests/
│   ├── test_performance_optimizations.py
│   └── test_drive_and_internship.py
├── .env.example
├── pyproject.toml
├── wrangler.toml
└── README.md
```

---

## 4. Key API Endpoints

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/` | `GET` | Service metadata & runtime status |
| `/api/v1/d1-probe` | `GET` | D1 connectivity & schema table verification |
| `/api/v1/auth/firebase/session` | `POST` | Verify Firebase ID token & issue role-scoped session JWT |
| `/api/v1/auth/me` | `GET` | Retrieve authenticated user profile & accessible portals |
| `/api/v1/auth/logout` | `POST` | Revoke active session token |
| `/api/v1/students/me/drive-folder` | `GET` | Return authenticated student's verified Google Drive folder & semester links |
| `/api/v1/achievements/{id}/files` | `GET`, `POST` | List or upload categorized PDF/image evidence (`offer_letter`, `completion_certificate`, `certificate`) into semester Drive folders |
| `/api/v1/files/{file_id}/content` | `GET` | Role-verified private Google Drive evidence proxy |
| `/api/v1/admin/semesters/{id}/provision-drive` | `POST` | Idempotent batched creation/reuse of `Semester N` folders across all students in Drive |
| `/api/v1/admin/semesters/drive-audit` | `GET` | Dynamic Drive semester folder audit report |

---

## 5. Google Drive & Internship Storage Model

1. **Student & Semester Folder Hierarchy:**
   - Each student has a dedicated root folder (`{REGISTER_NUMBER}_{NAME}`) containing `Semester 1` .. `Semester 8` subfolders mapped in `student_semester_folders`.
   - When an Admin opens a semester in Semester Management, the portal automatically provisions that semester's subfolder across all students idempotently with progress tracking and failed-only retry.
   - Students can access their own verified Google Drive folder exclusively from **Settings -> My Documents**.
2. **Internship Dual Document Uploads:**
   - Internship submissions require two separate PDFs: **Offer Letter** (`document_type = 'offer_letter'`) and **Completion Certificate** (`document_type = 'completion_certificate'`).
   - Both files are uploaded to the student's corresponding semester Drive folder and displayed separately to Mentors and HODs during inspection.
3. **Security & Privacy:**
   - All Drive files remain private; direct public Drive file links and OAuth credentials are never exposed to the browser.

---

## 6. Development, Testing & Deployment Commands

### Local Development
```bash
npx wrangler dev
```

### Run Backend Unit Tests
```bash
pytest tests/test_performance_optimizations.py tests/test_drive_and_internship.py -v
```

### Database Migrations (Production)
```bash
npx wrangler d1 execute cce-pgpa-db-prod --env production --remote --file=migrations/0011_internship_document_type.sql
```

### Deploy Production Worker
```bash
npx wrangler deploy --env production
```
