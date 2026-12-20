CREATE TABLE project_members (
    project_id uuid NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    -- employee-service's ID: another service's table, so no foreign key
    employee_id uuid NOT NULL,
    allocation smallint NOT NULL CHECK (allocation BETWEEN 0 AND 100 AND allocation % 10 = 0),
    joined_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, employee_id)
);

CREATE INDEX project_members_by_employee ON project_members (employee_id);
