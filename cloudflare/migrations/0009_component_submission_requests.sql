-- ==============================================================================
-- CCE-PGPA Cloudflare D1 Migration: 0009_component_submission_requests.sql
-- Module: Component Submission Request & Student Notification System
-- Description: Additive tables for HOD/Admin PGPA component submission requests
--              and per-student recipient/read/submission tracking.
-- ==============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS component_submission_requests (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    component_id TEXT NOT NULL REFERENCES pgpa_components (id) ON DELETE RESTRICT,
    semester_id TEXT NOT NULL REFERENCES semesters (id) ON DELETE RESTRICT,
    deadline TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'closed', 'archived')),
    notification_id TEXT REFERENCES notifications (id) ON DELETE SET NULL,
    target_audience TEXT NOT NULL DEFAULT 'all_students',
    idempotency_key TEXT UNIQUE,
    created_by TEXT REFERENCES users (id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    updated_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    published_at TEXT,
    closed_at TEXT,
    archived_at TEXT
);

CREATE INDEX IF NOT EXISTS ix_csr_status ON component_submission_requests (status);
CREATE INDEX IF NOT EXISTS ix_csr_comp_sem ON component_submission_requests (component_id, semester_id);
CREATE INDEX IF NOT EXISTS ix_csr_notif ON component_submission_requests (notification_id);
CREATE INDEX IF NOT EXISTS ix_csr_created ON component_submission_requests (created_at);

CREATE TABLE IF NOT EXISTS component_submission_request_recipients (
    id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL REFERENCES component_submission_requests (id) ON DELETE CASCADE,
    student_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    notification_id TEXT REFERENCES notifications (id) ON DELETE SET NULL,
    read_at TEXT,
    submitted_at TEXT,
    achievement_id TEXT REFERENCES achievements (id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submitted')),
    created_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    updated_at TEXT NOT NULL DEFAULT (DATETIME('now')),
    UNIQUE (request_id, student_id)
);

CREATE INDEX IF NOT EXISTS ix_csrr_req_status ON component_submission_request_recipients (request_id, status);
CREATE INDEX IF NOT EXISTS ix_csrr_student ON component_submission_request_recipients (student_id, request_id);
