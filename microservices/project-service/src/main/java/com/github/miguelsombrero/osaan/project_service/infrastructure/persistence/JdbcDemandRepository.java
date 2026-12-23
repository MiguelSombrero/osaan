package com.github.miguelsombrero.osaan.project_service.infrastructure.persistence;

import com.github.miguelsombrero.osaan.project_service.domain.Demand;
import com.github.miguelsombrero.osaan.project_service.domain.DemandRepository;
import com.github.miguelsombrero.osaan.project_service.domain.DemandTerms;
import com.github.miguelsombrero.osaan.project_service.domain.RequiredCompetence;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
class JdbcDemandRepository implements DemandRepository {

    private record Row(UUID demandId, int people) {
    }

    private final JdbcClient jdbc;

    @Override
    public Optional<Demand> find(UUID projectId) {
        Map<Row, List<RequiredCompetence>> demands = new LinkedHashMap<>();
        jdbc.sql("""
                        SELECT d.id, d.people, c.skill_id, c.minimum_rating
                        FROM demands d JOIN demand_competences c ON c.demand_id = d.id
                        WHERE d.project_id = :project                         """)
                .param("project", projectId)
                .query((row, index) -> demands
                        .computeIfAbsent(new Row(row.getObject("id", UUID.class), row.getInt("people")), key -> new ArrayList<>())
                        .add(new RequiredCompetence(row.getObject("skill_id", UUID.class), row.getInt("minimum_rating"))))
                .list();
        return demands.entrySet().stream()
                .map(entry -> new Demand(entry.getKey().demandId(), new DemandTerms(entry.getValue(), entry.getKey().people())))
                .findFirst();
    }

    // The old demand goes and the new one comes, competences included, in one write
    @Override
    @Transactional
    public void save(UUID projectId, Demand demand) {
        remove(projectId);
        jdbc.sql("INSERT INTO demands (id, project_id, people) VALUES (:id, :project, :people)")
                .param("id", demand.id())
                .param("project", projectId)
                .param("people", demand.terms().people())
                .update();
        demand.terms().competences().forEach(competence -> jdbc.sql(
                        "INSERT INTO demand_competences (demand_id, skill_id, minimum_rating) VALUES (:demand, :skill, :rating)")
                .param("demand", demand.id())
                .param("skill", competence.skillId())
                .param("rating", competence.minimumRating())
                .update());
    }

    @Override
    public boolean remove(UUID projectId) {
        return jdbc.sql("DELETE FROM demands WHERE project_id = :project")
                .param("project", projectId)
                .update() != 0;
    }

    @Override
    public void remove(UUID projectId, UUID demandId) {
        jdbc.sql("DELETE FROM demands WHERE id = :id AND project_id = :project")
                .param("id", demandId)
                .param("project", projectId)
                .update();
    }
}
