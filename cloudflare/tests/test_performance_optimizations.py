import asyncio
import sqlite3
import sys
import tempfile
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from cache_utils import worker_cache
from dal import D1DAL
from component_requests_dal import ComponentRequestsDAL
from notifications_dal import NotificationsDAL


class _ResultMeta:
    def __init__(self, changes=0):
        self.changes = changes


class _ExecResult:
    def __init__(self, results=None, changes=0):
        self.results = results or []
        self.meta = _ResultMeta(changes=changes)


class _PreparedStmt:
    def __init__(self, conn: sqlite3.Connection, sql: str, counter: list):
        self.conn = conn
        self.sql = sql
        self.params = ()
        self.counter = counter

    def bind(self, *params):
        self.params = params
        return self

    async def all(self):
        self.counter[0] += 1
        cur = self.conn.execute(self.sql, self.params)
        cols = [d[0] for d in cur.description] if cur.description else []
        rows = [dict(zip(cols, r)) for r in cur.fetchall()]
        return _ExecResult(results=rows)

    async def first(self):
        self.counter[0] += 1
        cur = self.conn.execute(self.sql, self.params)
        cols = [d[0] for d in cur.description] if cur.description else []
        row = cur.fetchone()
        return dict(zip(cols, row)) if row else None

    async def run(self):
        self.counter[0] += 1
        cur = self.conn.execute(self.sql, self.params)
        self.conn.commit()
        return _ExecResult(changes=cur.rowcount)


class _CountingD1Adapter:
    def __init__(self, db_path: str):
        self.conn = sqlite3.connect(db_path)
        self.query_count = [0]

    def prepare(self, sql: str):
        return _PreparedStmt(self.conn, sql, self.query_count)

    def close(self):
        self.conn.close()


class TestPerformanceOptimizations(unittest.TestCase):
    def setUp(self):
        worker_cache.clear()
        self.db = _CountingD1Adapter(":memory:")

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
        ):
            sql_text = (ROOT / "migrations" / sql_name).read_text(encoding="utf-8")
            self.db.conn.executescript(sql_text)

        # Ensure runtime-added columns exist in test SQLite
        cols = {r[1] for r in self.db.conn.execute("PRAGMA table_info(semesters)").fetchall()}
        if "is_default" not in cols:
            self.db.conn.execute("ALTER TABLE semesters ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0")

        # Seed minimal synthetic rows
        self.db.conn.execute(
            "INSERT INTO semesters (id, semester_number, display_name, is_enabled, is_default) VALUES ('sem3', 3, 'Semester 3', 1, 1)"
        )
        self.db.conn.execute(
            "INSERT INTO pgpa_components (id, name, slug, display_order, is_active, is_visible, credit_value, submission_mode, grading_strategy, requires_verification) VALUES ('comp1', 'Internship', 'internship', 1, 1, 1, 3, 'student', 'direct', 1)"
        )
        self.db.conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, role, is_active) VALUES ('m1', 'm1@example.edu', 'Mentor One', 'hash', 'mentor', 1)"
        )
        for idx in range(1, 11):
            sid = f"s{idx}"
            self.db.conn.execute(
                "INSERT INTO users (id, email, full_name, password_hash, role, is_active) VALUES (?, ?, ?, 'hash', 'student', 1)",
                (sid, f"{sid}@example.edu", f"Student {idx}"),
            )
            self.db.conn.execute(
                "INSERT INTO student_profiles (id, user_id, register_number, department, year, section, semester, batch) VALUES (?, ?, ?, 'CCE', 2, 'A', 'III SEM', '2025-2029')",
                (f"sp{idx}", sid, f"REG{idx:03d}"),
            )
        self.db.conn.commit()
        self.dal = D1DAL(self.db)

    def tearDown(self):
        self.db.close()
        worker_cache.clear()

    def test_indexes_exist_and_used_in_query_plan(self):
        indexes = {
            r[0]
            for r in self.db.conn.execute(
                "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'ix_%'"
            ).fetchall()
        }
        expected = {
            "ix_achievements_student_status_sem",
            "ix_achievements_status_created",
            "ix_achievements_comp_sem_status",
            "ix_comp_results_student_sem_comp",
            "ix_manual_points_student_sem",
            "ix_messages_recipient_read_created",
            "ix_messages_sender_created",
            "ix_student_sem_pgpa_student_sem",
            "ix_users_role_active",
            "ix_event_sub_status_submitted",
        }
        self.assertTrue(expected.issubset(indexes))

        plan = self.db.conn.execute(
            "EXPLAIN QUERY PLAN SELECT * FROM achievements WHERE student_id = 's1' AND status = 'approved' AND semester_id = 'sem3'"
        ).fetchall()
        plan_text = " ".join(str(row) for row in plan)
        self.assertIn("ix_achievements_student_status_sem", plan_text)

    def test_cache_hit_and_invalidation(self):
        async def run():
            self.db.query_count[0] = 0
            sems1 = await self.dal.get_semesters()
            self.assertEqual(len(sems1), 1)
            self.assertEqual(self.db.query_count[0], 1)

            # Second call should hit worker_cache with 0 D1 queries
            sems2 = await self.dal.get_semesters()
            self.assertEqual(len(sems2), 1)
            self.assertEqual(self.db.query_count[0], 1)

            # Mutating semester status invalidates cache
            await self.dal.update_semester_status("sem3", False)
            count_before = self.db.query_count[0]
            sems3 = await self.dal.get_semesters()
            self.assertFalse(sems3[0]["is_enabled"])
            self.assertEqual(self.db.query_count[0], count_before + 1)

            # Department overview uses single query + cache
            self.db.query_count[0] = 0
            ov1 = await self.dal.get_department_overview()
            self.assertEqual(ov1["total_students"], 10)
            self.assertEqual(self.db.query_count[0], 1)
            ov2 = await self.dal.get_department_overview()
            self.assertEqual(ov2["total_students"], 10)
            self.assertEqual(self.db.query_count[0], 1)

        asyncio.run(run())

    def test_reassign_students_batched_queries(self):
        async def run():
            self.db.query_count[0] = 0
            student_ids = [f"s{i}" for i in range(1, 11)]
            count = await self.dal.reassign_students("m1", student_ids, "m1")
            self.assertEqual(count, 10)
            # 1 batched UPDATE + 1 batched INSERT = 2 SQL statements (instead of 20)
            self.assertEqual(self.db.query_count[0], 2)

        asyncio.run(run())

    def test_notifications_and_reconcile_batched(self):
        async def run():
            ndal = NotificationsDAL(self.db)
            self.db.conn.execute(
                "INSERT INTO notifications (id, title, short_message, category, priority, status, created_by) VALUES ('n1', 'Notice', 'Msg', 'general', 'normal', 'published', 'm1')"
            )
            self.db.conn.commit()
            self.db.query_count[0] = 0
            await ndal._populate_recipients("n1", [], "2026-12-10T00:00:00Z")
            # 1 SELECT all_students + 1 chunked multi-row INSERT for 10 students = 2 SQL statements
            self.assertEqual(self.db.query_count[0], 2)

            cr_dal = ComponentRequestsDAL(self.db)
            self.db.conn.execute(
                "INSERT INTO component_submission_requests (id, title, message, component_id, semester_id, deadline, status, created_by) VALUES ('req1', 'Internship', 'Submit', 'comp1', 'sem3', '2026-12-30T23:59:00Z', 'active', 'm1')"
            )
            self.db.conn.execute(
                "INSERT INTO component_submission_request_recipients (id, request_id, student_id, status) VALUES ('r1', 'req1', 's1', 'pending')"
            )
            self.db.conn.execute(
                "INSERT INTO achievements (id, student_id, component_id, semester_id, title, status, created_at) VALUES ('a1', 's1', 'comp1', 'sem3', 'Intern', 'pending', '2026-12-10T00:00:00Z')"
            )
            self.db.conn.commit()
            self.db.query_count[0] = 0
            await cr_dal._reconcile_submitted_recipients("req1", "comp1", "sem3")
            # Single set-based UPDATE
            self.assertEqual(self.db.query_count[0], 1)
            row = self.db.conn.execute(
                "SELECT status, achievement_id FROM component_submission_request_recipients WHERE id='r1'"
            ).fetchone()
            self.assertEqual(row[0], "submitted")
            self.assertEqual(row[1], "a1")

        asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
