import asyncio
import sqlite3
import sys
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from cache_utils import worker_cache
from dal import D1DAL


class _ResultMeta:
    def __init__(self, changes=0):
        self.changes = changes


class _ExecResult:
    def __init__(self, results=None, changes=0):
        self.results = results or []
        self.meta = _ResultMeta(changes=changes)


class _PreparedStmt:
    def __init__(self, conn: sqlite3.Connection, sql: str):
        self.conn = conn
        self.sql = sql
        self.params = ()

    def bind(self, *params):
        self.params = params
        return self

    async def all(self):
        cur = self.conn.execute(self.sql, self.params)
        cols = [d[0] for d in cur.description] if cur.description else []
        rows = [dict(zip(cols, r)) for r in cur.fetchall()]
        return _ExecResult(results=rows)

    async def first(self):
        cur = self.conn.execute(self.sql, self.params)
        cols = [d[0] for d in cur.description] if cur.description else []
        row = cur.fetchone()
        return dict(zip(cols, row)) if row else None

    async def run(self):
        cur = self.conn.execute(self.sql, self.params)
        self.conn.commit()
        return _ExecResult(changes=cur.rowcount)


class _MemoryD1:
    def __init__(self):
        self.conn = sqlite3.connect(":memory:")

    def prepare(self, sql: str):
        return _PreparedStmt(self.conn, sql)

    def close(self):
        self.conn.close()


class TestInternshipDualDocs(unittest.TestCase):
    def setUp(self):
        worker_cache.clear()
        self.db = _MemoryD1()
        for sql_name in (
            "0001_initial_schema.sql",
            "0003_events_and_forms.sql",
            "0004_advanced_events_and_forms.sql",
            "0005_templates_and_notifications.sql",
            "0006_integrated_event_notifications.sql",
            "0007_phase3_events_drive_and_lifecycle.sql",
            "0008_google_forms_settings.sql",
            "0009_component_submission_requests.sql",
            "0010_performance_indexes.sql",
            "0011_internship_document_type.sql",
        ):
            self.db.conn.executescript((ROOT / "migrations" / sql_name).read_text(encoding="utf-8"))

        self.db.conn.execute(
            "INSERT INTO semesters (id, semester_number, display_name, is_enabled) VALUES ('sem4', 4, 'Semester 4', 1)"
        )
        self.db.conn.execute(
            "INSERT INTO pgpa_components (id, name, slug, display_order, is_active, is_visible, credit_value, submission_mode, grading_strategy, requires_verification) VALUES ('comp_intern', 'Internship', 'internship', 1, 1, 1, 3, 'student', 'direct', 1)"
        )
        self.db.conn.execute(
            "INSERT INTO pgpa_components (id, name, slug, display_order, is_active, is_visible, credit_value, submission_mode, grading_strategy, requires_verification) VALUES ('comp_nptel', 'NPTEL', 'nptel', 2, 1, 1, 3, 'student', 'direct', 1)"
        )
        self.db.conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, role, is_active) VALUES ('s1', 's1@example.edu', 'Student One', 'hash', 'student', 1)"
        )
        self.db.conn.execute(
            "INSERT INTO student_profiles (id, user_id, register_number, department, year, section, semester, batch, google_drive_folder_id) VALUES ('sp1', 's1', 'SEC25CO001', 'CCE', 2, 'A', 'IV SEM', '2025-2029', 'drv_s1_root')"
        )
        self.db.conn.execute(
            "INSERT INTO achievements (id, student_id, component_id, semester_id, title, status) VALUES ('ach_intern', 's1', 'comp_intern', 'sem4', 'Internship at Acme', 'draft')"
        )
        self.db.conn.execute(
            "INSERT INTO achievements (id, student_id, component_id, semester_id, title, status) VALUES ('ach_nptel', 's1', 'comp_nptel', 'sem4', 'NPTEL Course', 'draft')"
        )
        self.db.conn.commit()
        self.dal = D1DAL(self.db)

    def tearDown(self):
        self.db.close()
        worker_cache.clear()

    def test_internship_requires_both_offer_letter_and_completion_certificate(self):
        async def run():
            # 0 files -> rejected
            with self.assertRaises(ValueError) as ctx0:
                await self.dal.submit_achievement("ach_intern", "s1")
            self.assertIn("Offer Letter", str(ctx0.exception))
            self.assertIn("Completion Certificate", str(ctx0.exception))

            # Only offer_letter -> rejected
            await self.dal.create_achievement_file(
                achievement_id="ach_intern",
                provider="google_drive",
                drive_file_id="drv_offer_1",
                drive_folder_id="drv_sem4",
                filename="offer.pdf",
                mime_type="application/pdf",
                size_bytes=1024,
                category="offer_letter",
                uploaded_by="s1",
            )
            with self.assertRaises(ValueError) as ctx1:
                await self.dal.submit_achievement("ach_intern", "s1")
            self.assertIn("Completion Certificate", str(ctx1.exception))

            # Add completion_certificate -> succeeds
            await self.dal.create_achievement_file(
                achievement_id="ach_intern",
                provider="google_drive",
                drive_file_id="drv_cert_1",
                drive_folder_id="drv_sem4",
                filename="completion.pdf",
                mime_type="application/pdf",
                size_bytes=2048,
                category="completion_certificate",
                uploaded_by="s1",
            )
            submitted = await self.dal.submit_achievement("ach_intern", "s1")
            self.assertEqual(submitted["status"], "pending")
            cats = {f["file_category"] for f in submitted["files"]}
            self.assertEqual(cats, {"offer_letter", "completion_certificate"})

            # Non-internship single file still works
            await self.dal.create_achievement_file(
                achievement_id="ach_nptel",
                provider="google_drive",
                drive_file_id="drv_nptel_1",
                drive_folder_id="drv_sem4",
                filename="nptel.pdf",
                mime_type="application/pdf",
                size_bytes=1024,
                category="certificate",
                uploaded_by="s1",
            )
            nptel_sub = await self.dal.submit_achievement("ach_nptel", "s1")
            self.assertEqual(nptel_sub["status"], "pending")

        asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
