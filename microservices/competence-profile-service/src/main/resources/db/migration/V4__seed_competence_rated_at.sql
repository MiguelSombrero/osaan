-- A few seeded ratings get a time, so a fresh environment has recent ratings to show
UPDATE competences SET rated_at = now() - seed.age
FROM (VALUES
    -- Jari Mäkinen, java
    ('b52f3c8d-43af-4e6e-8dfc-6a3c2f19c8a4'::uuid, 'a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5'::uuid, INTERVAL '2 hours'),
    -- Emilia Salonen, kafka
    ('b4d5e6f7-a8b9-40c1-d2e3-f4a5b6c7d8e9'::uuid, '8b9c0d1e-2f3a-4b5c-6d7e-9f0a1b2c3d4e'::uuid, INTERVAL '3 hours'),
    -- Kaisa Hautamäki, vite
    ('f2b3c4d5-e6f7-48a9-b0c1-d2e3f4a5b6c7'::uuid, '1c2d3e4f-5a6b-7c8d-9e0f-1a2b3c4d5e6f'::uuid, INTERVAL '26 hours'),
    -- Aleksi Järvinen, typescript
    ('e1a2b3c4-d5e6-47f8-a9b0-c1d2e3f4a5b6'::uuid, '1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d'::uuid, INTERVAL '28 hours'),
    -- Sari Niemi, adaptability
    ('d8f1a6c4-75e2-49b7-a3f1-8e7c2d49f3b2'::uuid, '5c6d7e8f-9a0b-1c2d-3e4f-7a8b9c0d1e2f'::uuid, INTERVAL '3 days'),
    -- Petri Leinonen, mentoring
    ('c5e6f7a8-b9c0-41d2-e3f4-a5b6c7d8e9f0'::uuid, '6d7e8f9a-0b1c-2d3e-4f5a-8b9c0d1e2f3a'::uuid, INTERVAL '4 days'),
    -- Timo Heikkinen, argocd
    ('a3c4d5e6-f7a8-49b0-c1d2-e3f4a5b6c7d8'::uuid, '8f9a0b1c-2d3e-4f5a-6b7c-9d0e1f2a3b4c'::uuid, INTERVAL '5 days')
) AS seed (employee_id, skill_id, age)
WHERE competences.employee_id = seed.employee_id AND competences.skill_id = seed.skill_id;
