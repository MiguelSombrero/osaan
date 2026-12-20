package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.domain.Allocation;
import com.github.miguelsombrero.osaan.project_service.domain.DuplicateProjectNameException;
import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
class JdbcProjectRepository implements ProjectRepository {

    private static final RowMapper<Project> PROJECT = (row, index) -> new Project(
            row.getObject("id", UUID.class),
            row.getString("owner_subject"),
            new ProjectDetails(row.getString("name"), row.getString("description")),
            List.of());

    private final JdbcClient jdbc;

    @Override
    public Project create(String ownerSubject, ProjectDetails details) {
        UUID id = UUID.randomUUID();
        int inserted = jdbc.sql("""
                        INSERT INTO projects (id, owner_subject, name, description)
                        VALUES (:id, :owner, :name, :description)
                        ON CONFLICT (owner_subject, lower(name)) DO NOTHING
                        """)
                .param("id", id)
                .param("owner", ownerSubject)
                .param("name", details.name())
                .param("description", details.description())
                .update();
        if (inserted == 0) {
            throw new DuplicateProjectNameException();
        }
        return new Project(id, ownerSubject, details, List.of());
    }

    @Override
    public List<Project> findByOwner(String ownerSubject) {
        return withMembers(jdbc.sql("SELECT id, owner_subject, name, description FROM projects WHERE owner_subject = :owner")
                .param("owner", ownerSubject)
                .query(PROJECT).list());
    }

    @Override
    public Optional<Project> find(UUID id, String ownerSubject) {
        return jdbc.sql("""
                        SELECT id, owner_subject, name, description FROM projects
                        WHERE id = :id AND owner_subject = :owner
                        """)
                .param("id", id)
                .param("owner", ownerSubject)
                .query(PROJECT).optional()
                .map(project -> withMembers(List.of(project)).getFirst());
    }

    @Override
    public Optional<Project> update(UUID id, String ownerSubject, ProjectDetails details) {
        try {
            return jdbc.sql("""
                            UPDATE projects SET name = :name, description = :description
                            WHERE id = :id AND owner_subject = :owner
                            RETURNING id, owner_subject, name, description
                            """)
                    .param("id", id)
                    .param("owner", ownerSubject)
                    .param("name", details.name())
                    .param("description", details.description())
                    .query(PROJECT).optional()
                    .map(project -> withMembers(List.of(project)).getFirst());
        } catch (DuplicateKeyException conflict) {
            throw new DuplicateProjectNameException();
        }
    }

    @Override
    public boolean delete(UUID id, String ownerSubject) {
        return jdbc.sql("DELETE FROM projects WHERE id = :id AND owner_subject = :owner")
                .param("id", id)
                .param("owner", ownerSubject)
                .update() != 0;
    }

    // One query for all the projects, not one per project
    private List<Project> withMembers(List<Project> projects) {
        if (projects.isEmpty()) {
            return projects;
        }
        Map<UUID, List<Member>> members = new HashMap<>();
        jdbc.sql("""
                        SELECT project_id, employee_id, allocation FROM project_members
                        WHERE project_id IN (:ids) ORDER BY joined_at, employee_id
                        """)
                .param("ids", projects.stream().map(Project::id).toList())
                .query((row, index) -> members.computeIfAbsent(row.getObject("project_id", UUID.class), id -> new ArrayList<>())
                        .add(new Member(row.getObject("employee_id", UUID.class), new Allocation(row.getInt("allocation")))))
                .list();
        return projects.stream()
                .map(project -> new Project(project.id(), project.ownerSubject(), project.details(),
                        members.getOrDefault(project.id(), List.of())))
                .toList();
    }
}
