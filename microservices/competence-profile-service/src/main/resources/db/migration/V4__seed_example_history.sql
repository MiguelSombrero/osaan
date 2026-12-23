-- A year of example changes for local runs and dev; on staging seed_examples is false (ExampleHistoryConfig)
-- and this changes nothing. An example's last level is the competence's seeded rating. A competence rated
-- since it was seeded has a time, and gets no example.
WITH example (competence_id, level, age) AS (VALUES
    -- Liisa Laine: java declines to 1, react grows to 5
    ('30303030-aaaa-bbbb-cccc-555555555555'::uuid, 4, INTERVAL '12 months'),
    ('30303030-aaaa-bbbb-cccc-555555555555'::uuid, 2, INTERVAL '7 months'),
    ('30303030-aaaa-bbbb-cccc-555555555555'::uuid, 1, INTERVAL '2 months'),
    ('30303030-aaaa-bbbb-cccc-999999999999'::uuid, 2, INTERVAL '12 months'),
    ('30303030-aaaa-bbbb-cccc-999999999999'::uuid, 3, INTERVAL '8 months'),
    ('30303030-aaaa-bbbb-cccc-999999999999'::uuid, 4, INTERVAL '5 months'),
    ('30303030-aaaa-bbbb-cccc-999999999999'::uuid, 5, INTERVAL '1 month'),
    -- Jari Mäkinen: python grows to 3, docker declines to 4
    ('a4000004-0000-4000-8000-000000000002'::uuid, 1, INTERVAL '11 months'),
    ('a4000004-0000-4000-8000-000000000002'::uuid, 2, INTERVAL '6 months'),
    ('a4000004-0000-4000-8000-000000000002'::uuid, 3, INTERVAL '3 months'),
    ('a4000004-0000-4000-8000-000000000006'::uuid, 5, INTERVAL '10 months'),
    ('a4000004-0000-4000-8000-000000000006'::uuid, 4, INTERVAL '4 months'),
    -- Aleksi Järvinen: java grows to 5
    ('a6000006-0000-4000-8000-000000000001'::uuid, 3, INTERVAL '12 months'),
    ('a6000006-0000-4000-8000-000000000001'::uuid, 4, INTERVAL '6 months'),
    ('a6000006-0000-4000-8000-000000000001'::uuid, 5, INTERVAL '2 months'),
    -- Timo Heikkinen: java declines to 2
    ('a8000008-0000-4000-8000-000000000001'::uuid, 4, INTERVAL '12 months'),
    ('a8000008-0000-4000-8000-000000000001'::uuid, 3, INTERVAL '7 months'),
    ('a8000008-0000-4000-8000-000000000001'::uuid, 2, INTERVAL '3 months')
), replaced AS (
    DELETE FROM competence_rating_history h USING competences c
    WHERE '${seed_examples}' = 'true' AND c.id = h.competence_id AND c.rated_at IS NULL
        AND c.id IN (SELECT competence_id FROM example)
    RETURNING h.competence_id
)
INSERT INTO competence_rating_history (competence_id, rating, rated_at)
SELECT example.competence_id, example.level, now() - example.age
FROM example JOIN replaced USING (competence_id);
