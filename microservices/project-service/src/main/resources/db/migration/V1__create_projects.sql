CREATE TABLE projects (
    id uuid PRIMARY KEY,
    owner_subject text NOT NULL,
    name varchar(100) NOT NULL,
    description varchar(500)
);

CREATE UNIQUE INDEX project_names_per_owner ON projects (owner_subject, lower(name));
