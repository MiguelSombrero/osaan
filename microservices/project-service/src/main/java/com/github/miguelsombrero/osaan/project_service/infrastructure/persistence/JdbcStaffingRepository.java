package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.domain.Member;
import com.github.miguelsombrero.osaan.project_service.domain.StaffingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
class JdbcStaffingRepository implements StaffingRepository {

    private final JdbcClient jdbc;

    // The count is a statement of its own: one that waited for the lock would otherwise count with the snapshot
    // taken before the wait, and miss the member the lock's previous holder added
    @Override
    public Optional<Integer> lockProject(UUID projectId, String ownerSubject) {
        Optional<UUID> locked = jdbc.sql("SELECT id FROM projects WHERE id = :id AND owner_subject = :owner FOR UPDATE")
                .param("id", projectId)
                .param("owner", ownerSubject)
                .query(UUID.class).optional();
        return locked.map(id -> jdbc.sql("SELECT count(*) FROM project_members WHERE project_id = :id")
                .param("id", id)
                .query(Integer.class).single());
    }

    // Held by the transaction. A hash collision between two people only makes them wait for each other.
    @Override
    public void lockEmployee(UUID employeeId) {
        jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:employee, 0))")
                .param("employee", employeeId.toString())
                .query((row, index) -> 1).list();
    }

    @Override
    public boolean isMember(UUID projectId, UUID employeeId) {
        return jdbc.sql("SELECT count(*) FROM project_members WHERE project_id = :project AND employee_id = :employee")
                .param("project", projectId)
                .param("employee", employeeId)
                .query(Integer.class).single() > 0;
    }

    @Override
    public int allocatedElsewhere(UUID employeeId, UUID projectId) {
        return jdbc.sql("""
                        SELECT COALESCE(SUM(allocation), 0) FROM project_members
                        WHERE employee_id = :employee AND project_id <> :project
                        """)
                .param("employee", employeeId)
                .param("project", projectId)
                .query(Integer.class).single();
    }

    @Override
    public void add(UUID projectId, Member member) {
        jdbc.sql("INSERT INTO project_members (project_id, employee_id, allocation) VALUES (:project, :employee, :allocation)")
                .param("project", projectId)
                .param("employee", member.employeeId())
                .param("allocation", member.allocation().percent())
                .update();
    }

    @Override
    public void update(UUID projectId, Member member) {
        jdbc.sql("UPDATE project_members SET allocation = :allocation WHERE project_id = :project AND employee_id = :employee")
                .param("project", projectId)
                .param("employee", member.employeeId())
                .param("allocation", member.allocation().percent())
                .update();
    }

    @Override
    public boolean remove(UUID projectId, UUID employeeId) {
        return jdbc.sql("DELETE FROM project_members WHERE project_id = :project AND employee_id = :employee")
                .param("project", projectId)
                .param("employee", employeeId)
                .update() != 0;
    }

    @Override
    public Map<UUID, Integer> allocatedTotals(Collection<UUID> employeeIds) {
        Map<UUID, Integer> totals = new HashMap<>();
        if (employeeIds.isEmpty()) {
            return totals;
        }
        jdbc.sql("SELECT employee_id, SUM(allocation) AS total FROM project_members WHERE employee_id IN (:ids) GROUP BY employee_id")
                .param("ids", employeeIds)
                .query((row, index) -> totals.put(row.getObject("employee_id", UUID.class), row.getInt("total")))
                .list();
        return totals;
    }
}
