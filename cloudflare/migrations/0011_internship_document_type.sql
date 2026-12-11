-- Safe, additive column to distinguish Internship Offer Letter vs Completion Certificate
-- while preserving the existing file_category CHECK constraint on achievement_files.
ALTER TABLE achievement_files ADD COLUMN document_type TEXT;
CREATE INDEX IF NOT EXISTS ix_achievement_files_doc_type ON achievement_files (achievement_id, document_type);
