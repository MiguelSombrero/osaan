-- Example projects for local runs and dev. The owners are mikko and sari of the dev realm and the
-- people are employee-service's seeded employees (jari, kaisa, timo). Staging's realm gives its users
-- other subjects, so there seed_examples is false (ExampleProjectsConfig) and this inserts nothing.
-- Flyway runs the script once: an example someone deletes does not come back on a restart.
INSERT INTO projects (id, owner_subject, name, description)
SELECT id, owner_subject, name, description FROM (VALUES
    ('0b7a5e1c-3d2f-4a6b-9c8d-1e2f3a4b5c01'::uuid, 'a1b2c3d4-0002-4000-a000-000000000002', 'Project A', 'Example project of mikko'),
    ('0b7a5e1c-3d2f-4a6b-9c8d-1e2f3a4b5c02'::uuid, 'a1b2c3d4-0005-4000-a000-000000000005', 'Project B', 'Example project of sari')
) AS example (id, owner_subject, name, description)
WHERE '${seed_examples}' = 'true';

INSERT INTO project_members (project_id, employee_id, allocation)
SELECT project_id, employee_id, allocation FROM (VALUES
    ('0b7a5e1c-3d2f-4a6b-9c8d-1e2f3a4b5c01'::uuid, 'b52f3c8d-43af-4e6e-8dfc-6a3c2f19c8a4'::uuid, 100),
    ('0b7a5e1c-3d2f-4a6b-9c8d-1e2f3a4b5c01'::uuid, 'f2b3c4d5-e6f7-48a9-b0c1-d2e3f4a5b6c7'::uuid, 80),
    ('0b7a5e1c-3d2f-4a6b-9c8d-1e2f3a4b5c01'::uuid, 'a3c4d5e6-f7a8-49b0-c1d2-e3f4a5b6c7d8'::uuid, 50),
    ('0b7a5e1c-3d2f-4a6b-9c8d-1e2f3a4b5c02'::uuid, 'f2b3c4d5-e6f7-48a9-b0c1-d2e3f4a5b6c7'::uuid, 20),
    ('0b7a5e1c-3d2f-4a6b-9c8d-1e2f3a4b5c02'::uuid, 'a3c4d5e6-f7a8-49b0-c1d2-e3f4a5b6c7d8'::uuid, 50)
) AS example (project_id, employee_id, allocation)
WHERE '${seed_examples}' = 'true';
