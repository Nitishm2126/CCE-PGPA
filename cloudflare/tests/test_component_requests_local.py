#!/usr/bin/env python3
"""
Verification suite for Component Submission Request & Student Notification System.
Runs cleanly against an isolated temporary SQLite database with all migrations applied.
"""

import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "src"))

from dal import D1DAL
from component_requests_dal import ComponentRequestsDAL
from component_requests_routes import handle_component_requests
from notifications_dal import NotificationsDAL


class MockStatement:
    def __init__(self, conn: sqlite3.Connection, sql: str):
        self.conn = conn
        self.sql = sql
        self.params = []

    def bind(self, *params):
        self.params = [None if type(p).__name__ == "jsnull" else p for p in params]
        return self

    async def all(self):
        cur = self.conn.cursor()
        try:
            cur.execute(self.sql, self.params)
            rows = cur.fetchall()
            self.conn.commit()

            class Res:
                def __init__(self, results):
                    self.results = results

            return Res([dict(r) for r in rows])
        finally:
            cur.close()

    async def first(self):
        cur = self.conn.cursor()
        try:
            cur.execute(self.sql, self.params)
            row = cur.fetchone()
            self.conn.commit()
            return dict(row) if row else None
        finally:
            cur.close()

    async def run(self):
        cur = self.conn.cursor()
        try:
            cur.execute(self.sql, self.params)
            self.conn.commit()

            class RunRes:
                def __init__(self, lastrowid, rowcount):
                    self.meta = {"last_row_id": lastrowid, "changes": rowcount}

            return RunRes(cur.lastrowid, cur.rowcount)
        finally:
            cur.close()


class MockD1:
    def __init__(self, db_path: str):
        self.conn = sqlite3.connect(db_path)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys = ON")

    def prepare(self, sql: str):
        return MockStatement(self.conn, sql)

    def close(self):
        self.conn.close()


class MockEnv:
    def __init__(self, db: MockD1):
        self.DB = db


class TestComponentRequestsWorkflow(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_file = str(Path(self.tmpdir.name) / "test_d1.sqlite")
        self.db = MockD1(self.db_file)
        self.env = MockEnv(self.db)

        for sql_name in (
            "0001_initial_schema.sql",
            "0002_seed_data.sql",
            "0003_events_and_forms.sql",
            "0004_advanced_events_and_forms.sql",
            "0005_templates_and_notifications.sql",
            "0006_integrated_event_notifications.sql",
            "0007_phase3_events_drive_and_lifecycle.sql",
            "0008_google_forms_settings.sql",
            "0009_component_submission_requests.sql",
        ):
            sql_text = (ROOT / "migrations" / sql_name).read_text(encoding="utf-8")
            self.db.conn.executescript(sql_text)

        cols = [r[1] for r in self.db.conn.execute("PRAGMA table_info(semesters)").fetchall()]
        if "is_default" not in cols:
            self.db.conn.execute("ALTER TABLE semesters ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0")
            self.db.conn.execute(
                "UPDATE semesters SET is_default = 1 WHERE id = 's0000000-0000-0000-0000-000000000003'"
            )
        self.db.conn.commit()

        # Fetch seeded users for testing
        self.hod_user = dict(
            self.db.conn.execute("SELECT id, role, email, full_name FROM users WHERE role='hod' LIMIT 1").fetchone()
        )
        self.admin_user = dict(
            self.db.conn.execute("SELECT id, role, email, full_name FROM users WHERE role='admin' LIMIT 1").fetchone()
        )
        students = self.db.conn.execute(
            "SELECT id, role, email, full_name FROM users WHERE role='student' AND is_active=1 ORDER BY id"
        ).fetchall()
        self.students = [dict(s) for s in students]
        self.mentor_user = dict(
            self.db.conn.execute("SELECT id, role, email, full_name FROM users WHERE role='mentor' LIMIT 1").fetchone()
        )

        self.intern_comp_id = "a0000001-0000-0000-0000-000000000010"  # Internship
        self.sem3_id = "s0000000-0000-0000-0000-000000000003"         # Semester 3
        self.sem2_id = "s0000000-0000-0000-0000-000000000002"         # Semester 2
        self.nptel_comp_id = "a0000001-0000-0000-0000-000000000006"   # NPTEL

    def tearDown(self):
        self.db.close()
        self.tmpdir.cleanup()

    async def test_full_hod_publish_and_student_submission_lifecycle(self):
        dal = ComponentRequestsDAL(self.db)
        core_dal = D1DAL(self.db)
        notif_dal = NotificationsDAL(self.db)

        # Verify 61 students exist in seeded DB
        summary = await dal.get_audience_summary()
        self.assertEqual(summary["recipient_count"], len(self.students))
        self.assertEqual(summary["recipient_count"], 61)

        # Student 0 ALREADY submitted Internship for Semester 3 prior to request publish
        pre_stu = self.students[0]
        pre_ach = await core_dal.create_achievement(
            pre_stu["id"],
            {
                "component_id": self.intern_comp_id,
                "semester_id": self.sem3_id,
                "title": "Internship at PreSubmitted Corp",
                "activity_type": "Core / with stipend",
                "organizer": "PreSubmitted Corp",
            },
        )
        await core_dal.submit_achievement(pre_ach["id"], pre_stu["id"])

        # Role guards: Student & Mentor denied on staff endpoints
        res_stu_forbidden = await handle_component_requests(
            None, "/api/v1/component-requests", "GET", {}, {}, self.students[1], core_dal, self.env
        )
        self.assertEqual(res_stu_forbidden.status, 403)
        res_mentor_forbidden = await handle_component_requests(
            None, "/api/v1/component-requests", "POST", {}, {}, self.mentor_user, core_dal, self.env
        )
        self.assertEqual(res_mentor_forbidden.status, 403)

        # HOD creates & publishes Internship + Semester 3 request with idempotency key
        payload = {
            "title": "Internship Submission Required",
            "message": "Students who completed their internship must submit details and certificate.",
            "component_id": self.intern_comp_id,
            "semester_id": self.sem3_id,
            "deadline": "2099-12-10T23:59",
            "publish_immediately": True,
            "idempotency_key": "idem_test_123",
        }
        res_create = await handle_component_requests(
            None, "/api/v1/component-requests", "POST", payload, {}, self.hod_user, core_dal, self.env
        )
        self.assertEqual(res_create.status, 201)
        created = json.loads(res_create.body)
        req_id = created["id"]
        self.assertEqual(created["status"], "active")
        self.assertEqual(created["total_recipients"], 61)
        self.assertEqual(created["submitted_count"], 1)  # Pre-submitted student counted!
        self.assertEqual(created["pending_count"], 60)

        # Duplicate publish / idempotency retry does NOT create duplicate request or recipients
        res_dup = await handle_component_requests(
            None, "/api/v1/component-requests", "POST", payload, {}, self.hod_user, core_dal, self.env
        )
        self.assertEqual(res_dup.status, 201)
        self.assertEqual(json.loads(res_dup.body)["id"], req_id)

        # Re-calling publish endpoint also stays idempotent (still 61 recipients, 1 notification)
        res_repub = await handle_component_requests(
            None, f"/api/v1/component-requests/{req_id}/publish", "POST", {}, {}, self.admin_user, core_dal, self.env
        )
        self.assertEqual(res_repub.status, 200)
        notif_cnt = self.db.conn.execute("SELECT COUNT(*) FROM notification_recipients").fetchone()[0]
        self.assertEqual(notif_cnt, 61)

        # Pre-submitted student sees status=submitted and 0 unread count
        s0_list = await dal.list_student_requests(pre_stu["id"])
        self.assertEqual(s0_list["unread_count"], 0)
        self.assertTrue(s0_list["requests"][0]["is_submitted"])
        self.assertEqual(await notif_dal.get_student_unread_count(pre_stu["id"]), 0)

        # Student 1 and Student 2 have independent unread state
        stu1 = self.students[1]
        stu2 = self.students[2]
        s1_list = await dal.list_student_requests(stu1["id"])
        s2_list = await dal.list_student_requests(stu2["id"])
        self.assertEqual(s1_list["unread_count"], 1)
        self.assertEqual(s2_list["unread_count"], 1)
        self.assertFalse(s1_list["requests"][0]["is_submitted"])

        # Student 1 marks request read -> Student 2 remains unread
        await handle_component_requests(
            None, f"/api/v1/student/submission-requests/{req_id}/read", "POST", {}, {}, stu1, core_dal, self.env
        )
        self.assertEqual((await dal.list_student_requests(stu1["id"]))["unread_count"], 0)
        self.assertEqual(await notif_dal.get_student_unread_count(stu1["id"]), 0)
        self.assertEqual((await dal.list_student_requests(stu2["id"]))["unread_count"], 1)
        self.assertEqual(await notif_dal.get_student_unread_count(stu2["id"]), 1)
        # Still visible in Student 1 list after reading until closed/expired
        self.assertEqual((await dal.list_student_requests(stu1["id"]))["count"], 1)

        # Validation rejects tampered component/semester on submission
        with self.assertRaises(ValueError):
            await dal.validate_student_request_for_submission(
                req_id, stu1["id"], self.nptel_comp_id, self.sem3_id
            )
        with self.assertRaises(ValueError):
            await dal.validate_student_request_for_submission(
                req_id, stu1["id"], self.intern_comp_id, self.sem2_id
            )

        # Student 1 submits through existing achievements flow
        await dal.validate_student_request_for_submission(
            req_id, stu1["id"], self.intern_comp_id, self.sem3_id
        )
        ach1 = await core_dal.create_achievement(
            stu1["id"],
            {
                "component_id": self.intern_comp_id,
                "semester_id": self.sem3_id,
                "title": "Internship at Acme Systems",
                "activity_type": "Core / with stipend",
                "organizer": "Acme Systems",
            },
        )
        await core_dal.submit_achievement(ach1["id"], stu1["id"])

        # Request progress now shows 2/61 submitted and Student 1 notification marks Submitted
        s1_after = await dal.list_student_requests(stu1["id"])
        self.assertTrue(s1_after["requests"][0]["is_submitted"])
        self.assertFalse(s1_after["requests"][0]["can_submit"])
        detail = await dal.get_request_detail(req_id)
        self.assertEqual(detail["submitted_count"], 2)
        self.assertEqual(detail["pending_count"], 59)

        # Duplicate submission via request is blocked
        with self.assertRaises(ValueError):
            await dal.validate_student_request_for_submission(
                req_id, stu1["id"], self.intern_comp_id, self.sem3_id
            )

        # HOD/Admin edits active request message & deadline
        res_edit = await handle_component_requests(
            None,
            f"/api/v1/component-requests/{req_id}",
            "PUT",
            {"message": "Updated deadline notice for Internship.", "deadline": "2099-12-15T23:59"},
            {},
            self.hod_user,
            core_dal,
            self.env,
        )
        self.assertEqual(res_edit.status, 200)
        self.assertEqual(json.loads(res_edit.body)["message"], "Updated deadline notice for Internship.")

        # Close request preserves existing achievements and hides active bell item
        res_close = await handle_component_requests(
            None, f"/api/v1/component-requests/{req_id}/close", "POST", {}, {}, self.hod_user, core_dal, self.env
        )
        self.assertEqual(res_close.status, 200)
        self.assertEqual(json.loads(res_close.body)["request"]["status"], "closed")
        self.assertEqual((await dal.list_student_requests(stu2["id"]))["count"], 0)
        self.assertEqual(await notif_dal.get_student_unread_count(stu2["id"]), 0)
        ach_count = self.db.conn.execute("SELECT COUNT(*) FROM achievements WHERE id = ?", (ach1["id"],)).fetchone()[0]
        self.assertEqual(ach_count, 1)

    async def test_expired_deadline_archive_and_student_isolation(self):
        dal = ComponentRequestsDAL(self.db)
        core_dal = D1DAL(self.db)
        stu1 = self.students[1]
        stu2 = self.students[2]

        # Create draft, then edit before publishing
        draft_res = await handle_component_requests(
            None,
            "/api/v1/component-requests",
            "POST",
            {
                "title": "NPTEL Certificate Request",
                "message": "Initial draft message.",
                "component_id": self.nptel_comp_id,
                "semester_id": self.sem3_id,
                "deadline": "2020-01-15T23:59",
                "publish_immediately": False,
            },
            {},
            self.admin_user,
            core_dal,
            self.env,
        )
        self.assertEqual(draft_res.status, 201)
        draft_req = json.loads(draft_res.body)
        req_id = draft_req["id"]
        self.assertEqual(draft_req["status"], "draft")

        # Student cannot access a draft or unknown request
        stu_draft_get = await handle_component_requests(
            None,
            f"/api/v1/student/submission-requests/{req_id}",
            "GET",
            {},
            {},
            stu1,
            core_dal,
            self.env,
        )
        self.assertEqual(stu_draft_get.status, 404)

        # Publish past-deadline request -> visible with is_deadline_passed=True and effective_status=expired
        await handle_component_requests(
            None,
            f"/api/v1/component-requests/{req_id}/publish",
            "POST",
            {},
            {},
            self.admin_user,
            core_dal,
            self.env,
        )
        stu1_list = await dal.list_student_requests(stu1["id"])
        expired_item = next((r for r in stu1_list["requests"] if r["id"] == req_id), None)
        self.assertIsNotNone(expired_item)
        self.assertTrue(expired_item["is_deadline_passed"])
        self.assertEqual(expired_item["status"], "expired")
        # Expired items must not inflate unread urgent count
        self.assertEqual(stu1_list["unread_count"], 0)

        # Staff archive request moves it cleanly to archived
        arch_res = await handle_component_requests(
            None,
            f"/api/v1/component-requests/{req_id}/archive",
            "POST",
            {},
            {},
            self.hod_user,
            core_dal,
            self.env,
        )
        self.assertEqual(arch_res.status, 200)
        self.assertEqual(json.loads(arch_res.body)["request"]["status"], "archived")
        self.assertEqual((await dal.list_student_requests(stu2["id"]))["count"], 0)

    async def test_delete_submission_request_authorization_cleanup_and_safety(self):
        core_dal = D1DAL(self.env.DB)
        dal = ComponentRequestsDAL(self.env.DB)
        notif_dal = NotificationsDAL(self.env.DB)

        stu1, stu2 = self.students[0], self.students[1]

        # Seed a submitted achievement for stu1 so we verify it is NEVER deleted when request is deleted
        ach_res = await core_dal.create_achievement(
            stu1["id"],
            {
                "component_id": self.nptel_comp_id,
                "semester_id": self.sem3_id,
                "title": "Cloud Computing NPTEL Elite",
                "activity_type": "Online Certification",
                "organizer": "NPTEL",
                "event_date": "2026-10-01",
            },
        )
        ach_id = ach_res["id"]
        await core_dal.submit_achievement(ach_id, stu1["id"])

        # Create & publish request targeting all students
        payload = {
            "component_id": self.nptel_comp_id,
            "semester_id": self.sem3_id,
            "title": "NPTEL Score Submission Campaign",
            "message": "Submit NPTEL certificates before deadline.",
            "deadline": "2026-12-20T23:59",
            "publish_immediately": True,
        }
        create_res = await handle_component_requests(
            None, "/api/v1/component-requests", "POST", payload, {}, self.hod_user, core_dal, self.env
        )
        self.assertEqual(create_res.status, 201)
        created = json.loads(create_res.body)
        req_id = created["id"]
        notif_id = created["notification_id"]
        self.assertIsNotNone(notif_id)

        # Confirm stu2 sees both request & campaign notification before delete
        self.assertEqual((await dal.list_student_requests(stu2["id"]))["count"], 1)
        self.assertTrue(any(n["id"] == notif_id for n in await notif_dal.list_student_notifications(stu2["id"])))

        # Student & Mentor cannot delete requests -> 403
        for unauth_user in (stu1, self.mentor_user):
            forbid_res = await handle_component_requests(
                None, f"/api/v1/component-requests/{req_id}", "DELETE", {}, {}, unauth_user, core_dal, self.env
            )
            self.assertEqual(forbid_res.status, 403)

        # HOD deletes active request -> 200
        del_res = await handle_component_requests(
            None, f"/api/v1/component-requests/{req_id}", "DELETE", {}, {}, self.hod_user, core_dal, self.env
        )
        self.assertEqual(del_res.status, 200)
        del_data = json.loads(del_res.body)
        self.assertEqual(del_data["action"], "deleted")
        self.assertEqual(del_data["deleted_notifications_count"], 1)

        # Verify request & recipient & notification rows are all removed
        self.assertIsNone(await dal.get_request_detail(req_id))
        self.assertEqual((await dal.list_student_requests(stu2["id"]))["count"], 0)
        self.assertFalse(any(n["id"] == notif_id for n in await notif_dal.list_student_notifications(stu2["id"])))
        notif_row = self.db.conn.execute("SELECT id FROM notifications WHERE id = ?", (notif_id,)).fetchone()
        self.assertIsNone(notif_row)
        rec_rows = self.db.conn.execute(
            "SELECT id FROM component_submission_request_recipients WHERE request_id = ?", (req_id,)
        ).fetchall()
        self.assertEqual(len(rec_rows), 0)

        # Verify student achievement data remains completely intact
        preserved_ach = self.db.conn.execute("SELECT id, title FROM achievements WHERE id = ?", (ach_id,)).fetchone()
        self.assertIsNotNone(preserved_ach)
        self.assertEqual(preserved_ach["title"], "Cloud Computing NPTEL Elite")

        # Deleting already-deleted or unknown request ID returns 404 gracefully
        not_found_res = await handle_component_requests(
            None, f"/api/v1/component-requests/{req_id}", "DELETE", {}, {}, self.admin_user, core_dal, self.env
        )
        self.assertEqual(not_found_res.status, 404)

        # Admin can also delete a draft request
        draft_res = await handle_component_requests(
            None,
            "/api/v1/component-requests",
            "POST",
            {**payload, "title": "Draft To Delete", "publish_immediately": False},
            {},
            self.admin_user,
            core_dal,
            self.env,
        )
        self.assertEqual(draft_res.status, 201)
        draft_id = json.loads(draft_res.body)["id"]
        admin_del_res = await handle_component_requests(
            None, f"/api/v1/component-requests/{draft_id}", "DELETE", {}, {}, self.admin_user, core_dal, self.env
        )
        self.assertEqual(admin_del_res.status, 200)
        self.assertIsNone(await dal.get_request_detail(draft_id))


if __name__ == "__main__":
    unittest.main()
