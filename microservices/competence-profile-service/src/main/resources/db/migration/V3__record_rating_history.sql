-- One entry per competence and day; removing the competence removes them
CREATE TABLE competence_rating_history (
    competence_id UUID NOT NULL REFERENCES competences (id) ON DELETE CASCADE,
    rating INT NOT NULL,
    -- Empty for what was rated before any time was kept
    rated_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX competence_rating_history_day_unique
    ON competence_rating_history (competence_id, ((rated_at AT TIME ZONE 'Europe/Helsinki')::date));

-- The last rating of a day in Finnish time is kept
CREATE FUNCTION record_competence_rating(competence UUID, level INT, at TIMESTAMPTZ) RETURNS void LANGUAGE sql AS $$
    INSERT INTO competence_rating_history (competence_id, rating, rated_at) VALUES (competence, level, at)
    ON CONFLICT (competence_id, ((rated_at AT TIME ZONE 'Europe/Helsinki')::date))
    DO UPDATE SET rating = EXCLUDED.rating, rated_at = EXCLUDED.rated_at
$$;

CREATE FUNCTION keep_competence_rating() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM record_competence_rating(NEW.id, NEW.rating, NEW.rated_at);
    RETURN NULL;
END $$;

-- Triggers, so that every write path is recorded, the release before this one's included
CREATE TRIGGER competences_rating_added AFTER INSERT ON competences
    FOR EACH ROW EXECUTE FUNCTION keep_competence_rating();

CREATE TRIGGER competences_rating_changed AFTER UPDATE OF rating ON competences
    FOR EACH ROW WHEN (OLD.rating IS DISTINCT FROM NEW.rating)
    EXECUTE FUNCTION keep_competence_rating();

INSERT INTO competence_rating_history (competence_id, rating, rated_at)
SELECT id, rating, rated_at FROM competences;
