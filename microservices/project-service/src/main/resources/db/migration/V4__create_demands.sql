CREATE TABLE demands (
    id uuid PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    people smallint NOT NULL CHECK (people BETWEEN 1 AND 5),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX demands_by_project ON demands (project_id);

CREATE TABLE demand_competences (
    demand_id uuid NOT NULL REFERENCES demands (id) ON DELETE CASCADE,
    -- skill-catalog-service's ID: another service's table, so no foreign key
    skill_id uuid NOT NULL,
    minimum_rating smallint NOT NULL CHECK (minimum_rating BETWEEN 1 AND 5),
    PRIMARY KEY (demand_id, skill_id)
);
