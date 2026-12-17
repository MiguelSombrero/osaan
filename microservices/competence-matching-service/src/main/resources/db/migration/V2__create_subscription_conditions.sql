-- A subscription holds one to five conditions. subscriptions.skill_id and rating stay and hold the first
-- condition, so that the release before this one, which reads only them, still runs on this schema.
CREATE TABLE subscription_conditions (
    subscription_id UUID NOT NULL REFERENCES subscriptions (id) ON DELETE CASCADE,
    ordinal INT NOT NULL,
    skill_id UUID NOT NULL,
    min_rating INT NOT NULL CHECK (min_rating BETWEEN 1 AND 5),
    PRIMARY KEY (subscription_id, ordinal),
    UNIQUE (subscription_id, skill_id)
);

INSERT INTO subscription_conditions (subscription_id, ordinal, skill_id, min_rating)
SELECT id, 0, skill_id, rating FROM subscriptions;

-- Matching looks for a condition on the rated skill whose minimum the rating reached, and a deleted
-- skill removes by skill_id
CREATE INDEX idx_subscription_conditions_skill_rating ON subscription_conditions (skill_id, min_rating);
