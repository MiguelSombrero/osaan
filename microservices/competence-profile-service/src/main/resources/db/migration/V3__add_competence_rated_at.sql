-- When the rating was last set. Added without a default, so that rows from before have no time
ALTER TABLE competences ADD COLUMN rated_at TIMESTAMPTZ;
ALTER TABLE competences ALTER COLUMN rated_at SET DEFAULT now();

CREATE INDEX competences_rated_at_idx ON competences (rated_at DESC, id);

-- A trigger, so that every write path keeps the time, and saving the same rating does not move it
CREATE FUNCTION set_competence_rated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.rated_at := now();
    RETURN NEW;
END $$;

CREATE TRIGGER competences_rated_at BEFORE UPDATE OF rating ON competences
    FOR EACH ROW WHEN (OLD.rating IS DISTINCT FROM NEW.rating)
    EXECUTE FUNCTION set_competence_rated_at();
