-- Safe, additive performance indexes for high-frequency D1 queries
-- Never drops or modifies existing tables or data

CREATE INDEX IF NOT EXISTS ix_achievements_student_status_sem
  ON achievements (student_id, status, semester_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_achievements_status_created
  ON achievements (status, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_achievements_comp_sem_status
  ON achievements (component_id, semester_id, status);

CREATE INDEX IF NOT EXISTS ix_comp_results_student_sem_comp
  ON student_component_results (student_id, semester_id, component_id);

CREATE INDEX IF NOT EXISTS ix_manual_points_student_sem
  ON manual_component_points (student_id, semester_id, component_id);

CREATE INDEX IF NOT EXISTS ix_messages_recipient_read_created
  ON messages (recipient_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_messages_sender_created
  ON messages (sender_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_student_sem_pgpa_student_sem
  ON student_semester_pgpa (student_id, semester_id);

CREATE INDEX IF NOT EXISTS ix_users_role_active
  ON users (role, is_active);

CREATE INDEX IF NOT EXISTS ix_event_sub_status_submitted
  ON event_submissions (event_id, submission_status, submitted_at DESC);
