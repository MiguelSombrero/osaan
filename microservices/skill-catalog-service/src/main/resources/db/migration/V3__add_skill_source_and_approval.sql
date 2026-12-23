-- The defaults keep the previous release's inserts valid: they are an admin's, and approved
ALTER TABLE skills
    ADD COLUMN source TEXT NOT NULL DEFAULT 'ADMIN' CHECK (source IN ('ADMIN', 'USER')),
    ADD COLUMN approved BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN added_by TEXT,
    ADD COLUMN added_at TIMESTAMPTZ;

CREATE INDEX skills_waiting_added_by ON skills (added_by) WHERE NOT approved;
