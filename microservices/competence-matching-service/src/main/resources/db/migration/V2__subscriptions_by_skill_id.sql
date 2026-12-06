-- A subscription referred to a skill by the name typed into the form. It now refers to the
-- catalog's skill by id. Development data is disposable, so the old rows are cleared, not migrated.
DELETE FROM subscriptions;

DROP INDEX idx_subscriptions_skill_rating;
ALTER TABLE subscriptions DROP COLUMN skill;
ALTER TABLE subscriptions ADD COLUMN skill_id UUID NOT NULL;

-- Matching runs skill_id = ? AND rating <= ?, and a deleted skill removes by skill_id
CREATE INDEX idx_subscriptions_skill_rating ON subscriptions (skill_id, rating);
