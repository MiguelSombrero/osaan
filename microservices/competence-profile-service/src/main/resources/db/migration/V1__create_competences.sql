CREATE TABLE competences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID NOT NULL,
    skill_id UUID NOT NULL,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5)
);

-- One competence per employee and skill; it also serves lookups by employee.
CREATE UNIQUE INDEX competences_employee_skill_unique ON competences (employee_id, skill_id);

-- Search and deleteBySkillId filter on the skill, search also on the rating.
CREATE INDEX competences_skill_rating_idx ON competences (skill_id, rating);
