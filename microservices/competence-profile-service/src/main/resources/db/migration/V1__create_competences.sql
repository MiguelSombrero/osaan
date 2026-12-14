CREATE TABLE competences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL,
    skill_id UUID NOT NULL,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    -- When the rating was last set; empty for most seeded ratings
    rated_at TIMESTAMPTZ DEFAULT now()
);

-- One competence per employee and skill; it also serves lookups by employee.
CREATE UNIQUE INDEX competences_employee_skill_unique ON competences (employee_id, skill_id);

-- Search and deleteBySkillId filter on the skill, search also on the rating.
CREATE INDEX competences_skill_rating_idx ON competences (skill_id, rating);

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
