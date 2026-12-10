"""
CCE-PGPA Component Submission Request & Notification DAL.
Manages HOD/Admin requests targeting all enrolled students for a specific PGPA
component and academic semester, synchronized with in-app notifications and
student achievement submissions in Cloudflare D1.
"""

import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

logger = logging.getLogger("cce_component_requests_dal")

IST_TZ = timezone(timedelta(hours=5, minutes=30))

try:
    from pyodide.ffi import jsnull as _PYODIDE_JS_NULL
except Exception:
    _PYODIDE_JS_NULL = None


def _get_js_null() -> Any:
    global _PYODIDE_JS_NULL
    if _PYODIDE_JS_NULL is not None:
        return _PYODIDE_JS_NULL
    try:
        from pyodide.ffi import jsnull
        _PYODIDE_JS_NULL = jsnull
        return _PYODIDE_JS_NULL
    except Exception:
        pass
    try:
        import js
        _PYODIDE_JS_NULL = js.JSON.parse("null")
        return _PYODIDE_JS_NULL
    except Exception:
        pass
    return None


def _sanitize_param(p: Any) -> Any:
    if p is None:
        return _get_js_null()
    return p


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_dict(r: Any) -> Dict[str, Any]:
    if r is None:
        return {}
    if isinstance(r, dict):
        return r
    if hasattr(r, "to_py"):
        try:
            return r.to_py()
        except Exception:
            pass
    try:
        return dict(r)
    except Exception:
        pass
    return {}


def parse_deadline_to_utc_iso(deadline_val: Any) -> str:
    """
    Normalizes an input deadline string into UTC ISO-8601.
    Naive timestamps (e.g. '2026-12-10T23:59') are interpreted in Asia/Kolkata (IST, UTC+05:30).
    """
    raw = str(deadline_val or "").strip()
    if not raw:
        raise ValueError("Submission deadline is required.")
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(raw)
    except Exception as exc:
        raise ValueError(f"Invalid deadline format '{deadline_val}'. Expected ISO date-time.") from exc

    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=IST_TZ)
    return dt.astimezone(timezone.utc).isoformat()


def format_ist_display(iso_str: Optional[str]) -> str:
    """Formats a UTC ISO timestamp in Asia/Kolkata human-readable form."""
    if not iso_str:
        return ""
    raw = str(iso_str).strip()
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        ist_dt = dt.astimezone(IST_TZ)
        return ist_dt.strftime("%d %B %Y, %I:%M %p IST")
    except Exception:
        return str(iso_str)


def is_deadline_passed(deadline_iso: Optional[str]) -> bool:
    if not deadline_iso:
        return False
    raw = str(deadline_iso).strip()
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=IST_TZ)
        return datetime.now(timezone.utc) > dt.astimezone(timezone.utc)
    except Exception:
        return False


class ComponentRequestsDAL:
    def __init__(self, db: Any):
        self.db = db

    async def query(self, sql: str, *params) -> List[Dict[str, Any]]:
        stmt = self.db.prepare(sql)
        if params:
            clean_params = [_sanitize_param(p) for p in params]
            stmt = stmt.bind(*clean_params)
        res = await stmt.all()
        results = getattr(res, "results", []) or []
        if hasattr(results, "to_py"):
            try:
                results = results.to_py()
            except Exception:
                pass
        return [_row_to_dict(r) for r in results]

    async def first(self, sql: str, *params) -> Optional[Dict[str, Any]]:
        stmt = self.db.prepare(sql)
        if params:
            clean_params = [_sanitize_param(p) for p in params]
            stmt = stmt.bind(*clean_params)
        r = await stmt.first()
        if r is None:
            return None
        if hasattr(r, "to_py"):
            try:
                return r.to_py()
            except Exception:
                pass
        return _row_to_dict(r)

    async def execute(self, sql: str, *params) -> Any:
        stmt = self.db.prepare(sql)
        if params:
            clean_params = [_sanitize_param(p) for p in params]
            stmt = stmt.bind(*clean_params)
        return await stmt.run()

    # =========================================================================
    # Audience & Reference Lookups
    # =========================================================================

    async def get_all_active_students(self) -> List[Dict[str, Any]]:
        return await self.query(
            """SELECT u.id as student_id, u.full_name, u.email,
                      sp.register_number, sp.section, sp.year, sp.batch,
                      m.full_name as mentor_name
               FROM users u
               JOIN student_profiles sp ON u.id = sp.user_id
               LEFT JOIN mentor_assignments ma ON ma.student_id = u.id AND ma.is_active = 1
               LEFT JOIN users m ON ma.mentor_id = m.id
               WHERE u.role = 'student' AND u.is_active = 1
               ORDER BY sp.register_number ASC"""
        )

    async def get_audience_summary(self) -> Dict[str, Any]:
        row = await self.first(
            """SELECT COUNT(*) as cnt
               FROM users u
               JOIN student_profiles sp ON u.id = sp.user_id
               WHERE u.role = 'student' AND u.is_active = 1"""
        )
        cnt = int(row["cnt"]) if row else 0
        return {
            "target_audience": "all_students",
            "label": f"All {cnt} Enrolled Students",
            "recipient_count": cnt,
        }

    async def _validate_component_and_semester(self, component_id: str, semester_id: str) -> tuple[Dict[str, Any], Dict[str, Any]]:
        comp = await self.first(
            """SELECT id, name, slug, is_active, is_visible, submission_mode
               FROM pgpa_components WHERE id = ?""",
            component_id,
        )
        if not comp:
            raise ValueError("Selected PGPA component not found.")
        if not comp.get("is_active") or not comp.get("is_visible"):
            raise ValueError(f"PGPA component '{comp['name']}' is currently disabled or hidden.")

        sem = await self.first(
            "SELECT id, semester_number, display_name, is_enabled FROM semesters WHERE id = ?",
            semester_id,
        )
        if not sem:
            raise ValueError("Selected academic semester not found.")
        return comp, sem

    # =========================================================================
    # HOD & Admin Request Lifecycle
    # =========================================================================

    async def create_request(self, data: Dict[str, Any], user_id: str) -> Dict[str, Any]:
        idempotency_key = str(data.get("idempotency_key") or "").strip() or None
        if idempotency_key:
            existing = await self.first(
                "SELECT id FROM component_submission_requests WHERE idempotency_key = ?",
                idempotency_key,
            )
            if existing:
                detail = await self.get_request_detail(existing["id"], include_recipients=False)
                if detail:
                    return detail

        component_id = str(data.get("component_id") or "").strip()
        semester_id = str(data.get("semester_id") or "").strip()
        title = str(data.get("title") or "").strip()
        message = str(data.get("message") or "").strip()
        deadline_iso = parse_deadline_to_utc_iso(data.get("deadline"))

        if not component_id:
            raise ValueError("PGPA Component is required.")
        if not semester_id:
            raise ValueError("Academic Semester is required.")
        if not title:
            raise ValueError("Notification Title is required.")
        if not message:
            raise ValueError("Notification Message is required.")

        await self._validate_component_and_semester(component_id, semester_id)

        req_id = f"csr_{uuid.uuid4().hex[:16]}"
        now = _utc_now_iso()

        await self.execute(
            """INSERT INTO component_submission_requests (
                id, title, message, component_id, semester_id, deadline,
                status, target_audience, idempotency_key, created_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'draft', 'all_students', ?, ?, ?, ?)""",
            req_id,
            title,
            message,
            component_id,
            semester_id,
            deadline_iso,
            idempotency_key,
            user_id,
            now,
            now,
        )

        publish_now = bool(data.get("publish_immediately")) or str(data.get("status") or "").lower() == "active"
        if publish_now:
            return await self.publish_request(req_id, user_id)

        return (await self.get_request_detail(req_id, include_recipients=False)) or {}

    async def publish_request(self, request_id: str, user_id: str) -> Dict[str, Any]:
        req = await self.first(
            """SELECT r.*, c.name as component_name, c.slug as component_slug,
                      s.semester_number, s.display_name as semester_display_name
               FROM component_submission_requests r
               JOIN pgpa_components c ON r.component_id = c.id
               JOIN semesters s ON r.semester_id = s.id
               WHERE r.id = ?""",
            request_id,
        )
        if not req:
            raise ValueError("Submission request not found.")

        if req["status"] in ("closed", "archived"):
            raise ValueError(f"Cannot publish a request that is already '{req['status']}'.")

        # Prevent duplicate publishing if already active with notification created
        if req["status"] == "active" and req.get("notification_id"):
            return (await self.get_request_detail(request_id, include_recipients=False)) or req

        now = _utc_now_iso()
        students = await self.get_all_active_students()

        # Check existing submitted/approved achievements for this component + semester
        existing_ach_rows = await self.query(
            """SELECT id, student_id, status, submitted_at, created_at
               FROM achievements
               WHERE component_id = ? AND semester_id = ?
                 AND status IN ('pending', 'under_review', 'approved')
               ORDER BY COALESCE(submitted_at, created_at) ASC""",
            req["component_id"],
            req["semester_id"],
        )
        submitted_map: Dict[str, Dict[str, Any]] = {}
        for a in existing_ach_rows:
            sid = str(a["student_id"])
            if sid not in submitted_map:
                submitted_map[sid] = a

        # Create or reuse linked notification master record
        notif_id = req.get("notification_id")
        if not notif_id:
            notif_id = f"notif_{uuid.uuid4().hex[:16]}"
            slug = str(req.get("component_slug") or "").lower()
            category = "internship" if "internship" in slug else "academic"
            sem_label = req.get("semester_display_name") or f"Semester {req.get('semester_number', '')}"
            deadline_text = format_ist_display(req["deadline"])
            detailed_msg = (
                f"Academic Semester: {sem_label}\n"
                f"Component: {req['component_name']}\n"
                f"Deadline: {deadline_text}"
            )
            cta_url = f"/student?tab=submit&requestId={request_id}"

            await self.execute(
                """INSERT INTO notifications (
                    id, title, short_message, detailed_message, category, priority,
                    cta_label, cta_url, audience_type, display_mode, status,
                    published_at, can_dismiss, created_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, 'important', 'Submit Now', ?, 'all', 'both', 'published', ?, 1, ?, ?, ?)""",
                notif_id,
                req["title"],
                req["message"],
                detailed_msg,
                category,
                cta_url,
                now,
                user_id,
                now,
                now,
            )
        else:
            await self.execute(
                "UPDATE notifications SET status = 'published', updated_at = ? WHERE id = ?",
                now,
                notif_id,
            )

        # Populate per-student request recipients & notification recipients without duplicates
        for stu in students:
            sid = str(stu["student_id"])
            ach = submitted_map.get(sid)
            rec_status = "submitted" if ach else "pending"
            sub_at = (ach.get("submitted_at") or ach.get("created_at") or now) if ach else None
            ach_id = ach["id"] if ach else None

            csrr_id = f"csrr_{uuid.uuid4().hex[:16]}"
            await self.execute(
                """INSERT OR IGNORE INTO component_submission_request_recipients (
                    id, request_id, student_id, notification_id,
                    submitted_at, achievement_id, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                csrr_id,
                request_id,
                sid,
                notif_id,
                sub_at,
                ach_id,
                rec_status,
                now,
                now,
            )

            nr_id = str(uuid.uuid4())
            nr_is_read = 1 if rec_status == "submitted" else 0
            nr_read_at = now if rec_status == "submitted" else None
            await self.execute(
                """INSERT OR IGNORE INTO notification_recipients (
                    id, notification_id, student_id, is_read, read_at, is_dismissed, created_at
                ) VALUES (?, ?, ?, ?, ?, 0, ?)""",
                nr_id,
                notif_id,
                sid,
                nr_is_read,
                nr_read_at,
                now,
            )

        await self.execute(
            """UPDATE component_submission_requests
               SET status = 'active',
                   notification_id = ?,
                   published_at = COALESCE(published_at, ?),
                   updated_at = ?
               WHERE id = ?""",
            notif_id,
            now,
            now,
            request_id,
        )

        return (await self.get_request_detail(request_id, include_recipients=False)) or {}

    async def _reconcile_submitted_recipients(self, request_id: str, component_id: str, semester_id: str) -> None:
        """
        Ensures any student who submitted a qualifying achievement for (component_id, semester_id)
        is reflected accurately in component_submission_request_recipients in a single set-based UPDATE.
        """
        now = _utc_now_iso()
        await self.execute(
            """UPDATE component_submission_request_recipients
               SET status = 'submitted',
                   submitted_at = COALESCE(
                       submitted_at,
                       (SELECT COALESCE(MAX(a.submitted_at), MAX(a.created_at), ?)
                        FROM achievements a
                        WHERE a.student_id = component_submission_request_recipients.student_id
                          AND a.component_id = ?
                          AND a.semester_id = ?
                          AND a.status IN ('pending', 'under_review', 'approved'))
                   ),
                   achievement_id = COALESCE(
                       achievement_id,
                       (SELECT a.id
                        FROM achievements a
                        WHERE a.student_id = component_submission_request_recipients.student_id
                          AND a.component_id = ?
                          AND a.semester_id = ?
                          AND a.status IN ('pending', 'under_review', 'approved')
                        ORDER BY a.created_at DESC
                        LIMIT 1)
                   ),
                   updated_at = ?
               WHERE request_id = ?
                 AND status = 'pending'
                 AND EXISTS (
                     SELECT 1 FROM achievements a
                     WHERE a.student_id = component_submission_request_recipients.student_id
                       AND a.component_id = ?
                       AND a.semester_id = ?
                       AND a.status IN ('pending', 'under_review', 'approved')
                 )""",
            now,
            component_id,
            semester_id,
            component_id,
            semester_id,
            now,
            request_id,
            component_id,
            semester_id,
        )

    def _enrich_request_row(self, row: Dict[str, Any]) -> Dict[str, Any]:
        expired = is_deadline_passed(row.get("deadline"))
        raw_status = str(row.get("status") or "draft").lower()
        effective_status = "expired" if raw_status == "active" and expired else raw_status

        total = int(row.get("total_recipients") or 0)
        submitted = int(row.get("submitted_count") or 0)
        pending = max(0, total - submitted)

        row["total_recipients"] = total
        row["submitted_count"] = submitted
        row["pending_count"] = pending
        row["read_count"] = int(row.get("read_count") or 0)
        row["is_deadline_passed"] = expired
        row["deadline_ist"] = format_ist_display(row.get("deadline"))
        row["effective_status"] = effective_status
        return row

    async def list_requests(
        self,
        status: Optional[str] = None,
        component_id: Optional[str] = None,
        semester_id: Optional[str] = None,
        search: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        # Keep active requests synchronized with live achievement submissions
        active_reqs = await self.query(
            "SELECT id, component_id, semester_id FROM component_submission_requests WHERE status = 'active'"
        )
        for ar in active_reqs:
            await self._reconcile_submitted_recipients(ar["id"], ar["component_id"], ar["semester_id"])

        sql = """
            SELECT r.*,
                   c.name as component_name, c.slug as component_slug,
                   s.semester_number, s.display_name as semester_display_name,
                   u.full_name as creator_name,
                   (SELECT COUNT(*) FROM component_submission_request_recipients csrr WHERE csrr.request_id = r.id) as total_recipients,
                   (SELECT COUNT(*) FROM component_submission_request_recipients csrr WHERE csrr.request_id = r.id AND csrr.status = 'submitted') as submitted_count,
                   (SELECT COUNT(*) FROM component_submission_request_recipients csrr WHERE csrr.request_id = r.id AND csrr.read_at IS NOT NULL) as read_count
            FROM component_submission_requests r
            JOIN pgpa_components c ON r.component_id = c.id
            JOIN semesters s ON r.semester_id = s.id
            LEFT JOIN users u ON r.created_by = u.id
            WHERE 1=1
        """
        params: List[Any] = []
        if status and status not in ("all", "expired"):
            sql += " AND r.status = ?"
            params.append(status)
        elif status == "expired":
            sql += " AND r.status = 'active'"

        if component_id and component_id != "all":
            sql += " AND r.component_id = ?"
            params.append(component_id)
        if semester_id and semester_id != "all":
            sql += " AND r.semester_id = ?"
            params.append(semester_id)
        if search and search.strip():
            pat = f"%{search.strip()}%"
            sql += " AND (r.title LIKE ? OR r.message LIKE ? OR c.name LIKE ?)"
            params.extend([pat, pat, pat])

        sql += " ORDER BY r.created_at DESC"
        rows = await self.query(sql, *params)
        enriched = [self._enrich_request_row(r) for r in rows]
        if status == "expired":
            enriched = [r for r in enriched if r["effective_status"] == "expired"]
        return enriched

    async def get_request_detail(self, request_id: str, include_recipients: bool = True) -> Optional[Dict[str, Any]]:
        base = await self.first(
            """SELECT r.*,
                      c.name as component_name, c.slug as component_slug,
                      s.semester_number, s.display_name as semester_display_name,
                      u.full_name as creator_name
               FROM component_submission_requests r
               JOIN pgpa_components c ON r.component_id = c.id
               JOIN semesters s ON r.semester_id = s.id
               LEFT JOIN users u ON r.created_by = u.id
               WHERE r.id = ?""",
            request_id,
        )
        if not base:
            return None

        if base["status"] == "active":
            await self._reconcile_submitted_recipients(request_id, base["component_id"], base["semester_id"])

        counts = await self.first(
            """SELECT COUNT(*) as total_recipients,
                      SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted_count,
                      SUM(CASE WHEN read_at IS NOT NULL THEN 1 ELSE 0 END) as read_count
               FROM component_submission_request_recipients
               WHERE request_id = ?""",
            request_id,
        )
        base["total_recipients"] = int((counts or {}).get("total_recipients") or 0)
        base["submitted_count"] = int((counts or {}).get("submitted_count") or 0)
        base["read_count"] = int((counts or {}).get("read_count") or 0)
        self._enrich_request_row(base)

        if include_recipients:
            recipients = await self.query(
                """SELECT csrr.id, csrr.request_id, csrr.student_id, csrr.read_at,
                          csrr.submitted_at, csrr.achievement_id, csrr.status as submission_status,
                          u.full_name as student_name, u.email as student_email,
                          sp.register_number, sp.section, sp.year,
                          m.full_name as mentor_name
                   FROM component_submission_request_recipients csrr
                   JOIN users u ON csrr.student_id = u.id
                   JOIN student_profiles sp ON u.id = sp.user_id
                   LEFT JOIN mentor_assignments ma ON ma.student_id = u.id AND ma.is_active = 1
                   LEFT JOIN users m ON ma.mentor_id = m.id
                   WHERE csrr.request_id = ?
                   ORDER BY sp.register_number ASC""",
                request_id,
            )
            base["recipients"] = recipients

        return base

    async def update_request(self, request_id: str, data: Dict[str, Any], user_id: str) -> Dict[str, Any]:
        existing = await self.first(
            "SELECT * FROM component_submission_requests WHERE id = ?",
            request_id,
        )
        if not existing:
            raise ValueError("Submission request not found.")
        if existing["status"] == "archived":
            raise ValueError("Archived requests cannot be edited.")

        title = str(data.get("title", existing["title"])).strip()
        message = str(data.get("message", existing["message"])).strip()
        if not title:
            raise ValueError("Notification Title cannot be empty.")
        if not message:
            raise ValueError("Notification Message cannot be empty.")

        deadline_iso = (
            parse_deadline_to_utc_iso(data["deadline"])
            if data.get("deadline")
            else existing["deadline"]
        )

        component_id = existing["component_id"]
        semester_id = existing["semester_id"]
        if existing["status"] == "draft":
            if data.get("component_id"):
                component_id = str(data["component_id"]).strip()
            if data.get("semester_id"):
                semester_id = str(data["semester_id"]).strip()
            await self._validate_component_and_semester(component_id, semester_id)

        now = _utc_now_iso()
        await self.execute(
            """UPDATE component_submission_requests
               SET title = ?, message = ?, component_id = ?, semester_id = ?,
                   deadline = ?, updated_at = ?
               WHERE id = ?""",
            title,
            message,
            component_id,
            semester_id,
            deadline_iso,
            now,
            request_id,
        )

        # Keep linked notifications row synchronized if published
        notif_id = existing.get("notification_id")
        if notif_id:
            comp = await self.first("SELECT name FROM pgpa_components WHERE id = ?", component_id)
            sem = await self.first("SELECT display_name, semester_number FROM semesters WHERE id = ?", semester_id)
            sem_label = (sem or {}).get("display_name") or f"Semester {(sem or {}).get('semester_number', '')}"
            detailed_msg = (
                f"Academic Semester: {sem_label}\n"
                f"Component: {(comp or {}).get('name', '')}\n"
                f"Deadline: {format_ist_display(deadline_iso)}"
            )
            await self.execute(
                """UPDATE notifications
                   SET title = ?, short_message = ?, detailed_message = ?, updated_at = ?
                   WHERE id = ?""",
                title,
                message,
                detailed_msg,
                now,
                notif_id,
            )

        return (await self.get_request_detail(request_id, include_recipients=False)) or {}

    async def close_request(self, request_id: str, user_id: str) -> Dict[str, Any]:
        existing = await self.first("SELECT * FROM component_submission_requests WHERE id = ?", request_id)
        if not existing:
            raise ValueError("Submission request not found.")
        if existing["status"] == "archived":
            raise ValueError("Archived requests cannot be closed.")

        now = _utc_now_iso()
        await self.execute(
            """UPDATE component_submission_requests
               SET status = 'closed', closed_at = COALESCE(closed_at, ?), updated_at = ?
               WHERE id = ?""",
            now,
            now,
            request_id,
        )
        if existing.get("notification_id"):
            await self.execute(
                "UPDATE notifications SET status = 'paused', updated_at = ? WHERE id = ?",
                now,
                existing["notification_id"],
            )
        return (await self.get_request_detail(request_id, include_recipients=False)) or {}

    async def archive_request(self, request_id: str, user_id: str) -> Dict[str, Any]:
        existing = await self.first("SELECT * FROM component_submission_requests WHERE id = ?", request_id)
        if not existing:
            raise ValueError("Submission request not found.")

        now = _utc_now_iso()
        await self.execute(
            """UPDATE component_submission_requests
               SET status = 'archived',
                   closed_at = COALESCE(closed_at, ?),
                   archived_at = COALESCE(archived_at, ?),
                   updated_at = ?
               WHERE id = ?""",
            now,
            now,
            now,
            request_id,
        )
        if existing.get("notification_id"):
            await self.execute(
                "UPDATE notifications SET status = 'archived', updated_at = ? WHERE id = ?",
                now,
                existing["notification_id"],
            )
        return (await self.get_request_detail(request_id, include_recipients=False)) or {}

    async def delete_request(self, request_id: str) -> Dict[str, Any]:
        """
        Safely deletes a component submission request (any lifecycle status)
        along with its recipient tracking rows and associated notification
        campaign records, while preserving all student PGPA achievements,
        grades, profiles, and uploaded evidence files.
        """
        clean_id = str(request_id or "").strip()
        if not clean_id:
            raise LookupError("Submission request not found.")

        existing = await self.first(
            "SELECT id, title, status, notification_id FROM component_submission_requests WHERE id = ?",
            clean_id,
        )
        if not existing:
            raise LookupError("Submission request not found.")

        # Collect all notification IDs associated with this request campaign
        notif_ids = set()
        if existing.get("notification_id"):
            notif_ids.add(str(existing["notification_id"]))

        rec_notif_rows = await self.query(
            """SELECT DISTINCT notification_id
               FROM component_submission_request_recipients
               WHERE request_id = ? AND notification_id IS NOT NULL""",
            clean_id,
        )
        for row in rec_notif_rows:
            if row.get("notification_id"):
                notif_ids.add(str(row["notification_id"]))

        cta_notif_rows = await self.query(
            "SELECT id FROM notifications WHERE cta_url = ?",
            f"/student?tab=submit&requestId={clean_id}",
        )
        for row in cta_notif_rows:
            if row.get("id"):
                notif_ids.add(str(row["id"]))

        # 1. Remove per-student request recipient tracking rows (does not touch achievements)
        await self.execute(
            "DELETE FROM component_submission_request_recipients WHERE request_id = ?",
            clean_id,
        )

        # 2. Remove associated campaign notifications and their student recipient rows in batch
        sorted_nids = sorted(notif_ids)
        for i in range(0, len(sorted_nids), 80):
            chunk = sorted_nids[i : i + 80]
            placeholders = ",".join(["?"] * len(chunk))
            await self.execute(
                f"DELETE FROM notification_recipients WHERE notification_id IN ({placeholders})",
                *chunk,
            )
            await self.execute(
                f"DELETE FROM notifications WHERE id IN ({placeholders})",
                *chunk,
            )

        # 3. Remove the submission request record itself
        await self.execute(
            "DELETE FROM component_submission_requests WHERE id = ?",
            clean_id,
        )

        return {
            "action": "deleted",
            "id": clean_id,
            "title": existing.get("title"),
            "deleted_notifications_count": len(notif_ids),
            "message": "Submission request deleted successfully",
        }

    async def delete_draft_request(self, request_id: str) -> Dict[str, Any]:
        return await self.delete_request(request_id)

    # =========================================================================
    # Student Request Notifications & Submission Sync
    # =========================================================================

    async def list_student_requests(self, student_id: str) -> Dict[str, Any]:
        rows = await self.query(
            """SELECT r.id, r.title, r.message, r.component_id, r.semester_id, r.deadline,
                      r.status, r.notification_id, r.published_at, r.created_at,
                      c.name as component_name, c.slug as component_slug,
                      c.is_active as component_is_active, c.is_visible as component_is_visible,
                      c.submission_mode,
                      s.semester_number, s.display_name as semester_display_name,
                      s.is_enabled as semester_is_enabled,
                      cfg.is_enabled as config_is_enabled,
                      csrr.id as recipient_id, csrr.read_at, csrr.submitted_at,
                      csrr.achievement_id, csrr.status as submission_status
               FROM component_submission_request_recipients csrr
               JOIN component_submission_requests r ON csrr.request_id = r.id
               JOIN pgpa_components c ON r.component_id = c.id
               JOIN semesters s ON r.semester_id = s.id
               LEFT JOIN component_semester_configs cfg
                 ON cfg.component_id = r.component_id AND cfg.semester_id = r.semester_id
               WHERE csrr.student_id = ?
                 AND r.status = 'active'
               ORDER BY
                 CASE WHEN csrr.status = 'pending' AND csrr.read_at IS NULL THEN 0 ELSE 1 END ASC,
                 r.published_at DESC""",
            student_id,
        )

        # Reconcile any qualifying student achievements lazily in case submitted before/outside request flow
        ach_rows = await self.query(
            """SELECT id, component_id, semester_id, status, submitted_at, created_at
               FROM achievements
               WHERE student_id = ?
                 AND status IN ('pending', 'under_review', 'approved')""",
            student_id,
        )
        ach_by_pair: Dict[tuple, Dict[str, Any]] = {}
        for a in ach_rows:
            k = (str(a["component_id"]), str(a["semester_id"]))
            if k not in ach_by_pair:
                ach_by_pair[k] = a

        now = _utc_now_iso()
        items: List[Dict[str, Any]] = []
        unread_pending_count = 0

        for row in rows:
            pair = (str(row["component_id"]), str(row["semester_id"]))
            matched_ach = ach_by_pair.get(pair)
            sub_status = str(row.get("submission_status") or "pending")
            submitted_at = row.get("submitted_at")
            ach_id = row.get("achievement_id")

            if matched_ach and sub_status != "submitted":
                sub_status = "submitted"
                ach_id = matched_ach["id"]
                submitted_at = matched_ach.get("submitted_at") or matched_ach.get("created_at") or now
                await self.execute(
                    """UPDATE component_submission_request_recipients
                       SET status = 'submitted',
                           submitted_at = COALESCE(submitted_at, ?),
                           achievement_id = COALESCE(achievement_id, ?),
                           updated_at = ?
                       WHERE id = ?""",
                    submitted_at,
                    ach_id,
                    now,
                    row["recipient_id"],
                )

            deadline_passed = is_deadline_passed(row.get("deadline"))
            is_submitted = sub_status == "submitted"
            is_read = bool(row.get("read_at"))
            sem_open = bool(row.get("semester_is_enabled", 1))
            cfg_enabled = True if row.get("config_is_enabled") is None else bool(row.get("config_is_enabled"))
            comp_locked = (
                not bool(row.get("component_is_active", 1))
                or not bool(row.get("component_is_visible", 1))
                or not cfg_enabled
                or row.get("submission_mode") == "hod_excel_import"
            )
            submission_disabled_reason: Optional[str] = None
            if not sem_open:
                submission_disabled_reason = f"{row.get('semester_display_name') or 'This semester'} is currently closed for submissions."
            elif comp_locked:
                submission_disabled_reason = f"{row.get('component_name')} is currently locked for {row.get('semester_display_name') or 'this semester'}."

            can_submit = (not is_submitted) and (submission_disabled_reason is None)
            if (not is_read) and (not is_submitted) and (not deadline_passed):
                unread_pending_count += 1

            items.append({
                "id": row["id"],
                "title": row["title"],
                "message": row["message"],
                "component_id": row["component_id"],
                "component_name": row["component_name"],
                "component_slug": row["component_slug"],
                "semester_id": row["semester_id"],
                "semester_number": row["semester_number"],
                "semester_display_name": row["semester_display_name"],
                "semester_is_enabled": sem_open,
                "deadline": row["deadline"],
                "deadline_ist": format_ist_display(row.get("deadline")),
                "status": "expired" if deadline_passed else row["status"],
                "notification_id": row.get("notification_id"),
                "published_at": row.get("published_at"),
                "is_read": is_read,
                "read_at": row.get("read_at"),
                "submission_status": sub_status,
                "is_submitted": is_submitted,
                "submitted_at": submitted_at,
                "achievement_id": ach_id,
                "is_deadline_passed": deadline_passed,
                "can_submit": can_submit,
                "submission_disabled_reason": submission_disabled_reason,
            })

        return {
            "requests": items,
            "count": len(items),
            "unread_count": unread_pending_count,
        }

    async def get_student_request_by_id(self, request_id: str, student_id: str, mark_read: bool = False) -> Optional[Dict[str, Any]]:
        res = await self.list_student_requests(student_id)
        match = next((r for r in res["requests"] if r["id"] == request_id), None)
        if not match:
            # Also check if request was closed/archived but student owns recipient record
            closed_row = await self.first(
                """SELECT r.id, r.title, r.message, r.component_id, r.semester_id, r.deadline,
                          r.status, r.notification_id, r.published_at,
                          c.name as component_name, c.slug as component_slug,
                          s.semester_number, s.display_name as semester_display_name,
                          s.is_enabled as semester_is_enabled,
                          csrr.read_at, csrr.submitted_at, csrr.achievement_id, csrr.status as submission_status
                   FROM component_submission_request_recipients csrr
                   JOIN component_submission_requests r ON csrr.request_id = r.id
                   JOIN pgpa_components c ON r.component_id = c.id
                   JOIN semesters s ON r.semester_id = s.id
                   WHERE csrr.request_id = ? AND csrr.student_id = ?""",
                request_id,
                student_id,
            )
            if not closed_row:
                return None
            return {
                "id": closed_row["id"],
                "title": closed_row["title"],
                "message": closed_row["message"],
                "component_id": closed_row["component_id"],
                "component_name": closed_row["component_name"],
                "component_slug": closed_row["component_slug"],
                "semester_id": closed_row["semester_id"],
                "semester_number": closed_row["semester_number"],
                "semester_display_name": closed_row["semester_display_name"],
                "semester_is_enabled": bool(closed_row.get("semester_is_enabled", 1)),
                "deadline": closed_row["deadline"],
                "deadline_ist": format_ist_display(closed_row.get("deadline")),
                "status": closed_row["status"],
                "notification_id": closed_row.get("notification_id"),
                "published_at": closed_row.get("published_at"),
                "is_read": bool(closed_row.get("read_at")),
                "read_at": closed_row.get("read_at"),
                "submission_status": closed_row.get("submission_status", "pending"),
                "is_submitted": closed_row.get("submission_status") == "submitted",
                "submitted_at": closed_row.get("submitted_at"),
                "achievement_id": closed_row.get("achievement_id"),
                "is_deadline_passed": is_deadline_passed(closed_row.get("deadline")),
                "can_submit": False,
                "submission_disabled_reason": f"This submission request is {closed_row['status']}.",
            }

        if mark_read and not match.get("is_read"):
            await self.mark_request_read(request_id, student_id)
            match["is_read"] = True
            match["read_at"] = _utc_now_iso()

        return match

    async def mark_request_read(self, request_id: str, student_id: str) -> Dict[str, Any]:
        rec = await self.first(
            """SELECT csrr.id, csrr.notification_id, csrr.read_at
               FROM component_submission_request_recipients csrr
               WHERE csrr.request_id = ? AND csrr.student_id = ?""",
            request_id,
            student_id,
        )
        if not rec:
            raise ValueError("Submission request notification not found for this student.")

        now = _utc_now_iso()
        await self.execute(
            """UPDATE component_submission_request_recipients
               SET read_at = COALESCE(read_at, ?), updated_at = ?
               WHERE id = ?""",
            now,
            now,
            rec["id"],
        )
        if rec.get("notification_id"):
            await self.execute(
                """UPDATE notification_recipients
                   SET is_read = 1, read_at = COALESCE(read_at, ?)
                   WHERE notification_id = ? AND student_id = ?""",
                now,
                rec["notification_id"],
                student_id,
            )
        return {"message": "Submission request marked as read.", "read_at": rec.get("read_at") or now}

    async def validate_student_request_for_submission(
        self,
        request_id: str,
        student_id: str,
        component_id: str,
        semester_id: str,
    ) -> Dict[str, Any]:
        """
        Server-side guard enforcing:
        - Student owns recipient record for this active request
        - Student cannot tamper component_id or semester_id
        - Duplicate submissions are blocked once request is already submitted
        """
        req = await self.get_student_request_by_id(request_id, student_id, mark_read=False)
        if not req:
            raise ValueError("Invalid submission request for this student.")
        if req["status"] in ("closed", "archived"):
            raise ValueError(f"This submission request has been {req['status']} and no longer accepts submissions.")
        if str(req["component_id"]) != str(component_id) or str(req["semester_id"]) != str(semester_id):
            raise ValueError("Selected component or semester does not match the HOD/Admin submission request.")
        if req.get("is_submitted"):
            raise ValueError(f"You have already submitted {req['component_name']} for {req['semester_display_name']}.")
        if req.get("submission_disabled_reason"):
            raise ValueError(str(req["submission_disabled_reason"]))
        return req

    async def sync_submission_for_student(
        self,
        student_id: str,
        component_id: Optional[str],
        semester_id: Optional[str],
        achievement_id: str,
    ) -> None:
        if not component_id or not semester_id:
            return
        now = _utc_now_iso()
        matching = await self.query(
            """SELECT csrr.id, csrr.notification_id
               FROM component_submission_request_recipients csrr
               JOIN component_submission_requests r ON csrr.request_id = r.id
               WHERE csrr.student_id = ?
                 AND r.component_id = ?
                 AND r.semester_id = ?
                 AND r.status = 'active'""",
            student_id,
            component_id,
            semester_id,
        )
        for row in matching:
            await self.execute(
                """UPDATE component_submission_request_recipients
                   SET status = 'submitted',
                       submitted_at = COALESCE(submitted_at, ?),
                       achievement_id = ?,
                       read_at = COALESCE(read_at, ?),
                       updated_at = ?
                   WHERE id = ?""",
                now,
                achievement_id,
                now,
                now,
                row["id"],
            )
            if row.get("notification_id"):
                await self.execute(
                    """UPDATE notification_recipients
                       SET is_read = 1,
                           read_at = COALESCE(read_at, ?),
                           clicked_at = COALESCE(clicked_at, ?)
                       WHERE notification_id = ? AND student_id = ?""",
                    now,
                    now,
                    row["notification_id"],
                    student_id,
                )
