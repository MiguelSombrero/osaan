package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.SkillDto;
import com.github.miguelsombrero.osaan.skill_catalog_service.api.mapper.ApiDomainSkillMapper;
import com.github.miguelsombrero.osaan.skill_catalog_service.application.port.ManageSkillsPort;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping(value = "/v1/admin/skills")
@SecurityRequirement(name = "bearer")
@Tag(name = "AdminSkills", description = "REST API for admin operations on skills")
class AdminSkillController {

    private final ManageSkillsPort manageSkillsPort;
    private final ApiDomainSkillMapper apiMapper;

    public AdminSkillController(ManageSkillsPort manageSkillsPort, ApiDomainSkillMapper apiMapper) {
        this.manageSkillsPort = manageSkillsPort;
        this.apiMapper = apiMapper;
    }

    @PostMapping
    @ApiResponse(responseCode = "201", description = "Created")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "409", description = "A skill with this name exists; while it waits for a decision, "
            + "the type is urn:osaan:problem:skill-awaits-review")
    @Operation(summary = "Create Skill", description = "Creates new skill and returns created skill with generated ID.")
    public ResponseEntity<SkillDto> createSkill(@Valid @RequestBody SkillDto skill) {
        Skill created = manageSkillsPort.createSkill(skill.getName());
        SkillDto dto = apiMapper.domainToApi(created);
        URI location = URI.create("/v1/admin/skills/" + dto.getId());
        return ResponseEntity.created(location).body(dto);
    }

    @DeleteMapping("/{skillId}")
    @ApiResponse(responseCode = "204", description = "No Content")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @Operation(summary = "Delete skill", description = "Delete skill by ID")
    public ResponseEntity<Void> deleteSkill(
            @Parameter(in = ParameterIn.PATH, required = true, example = "c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8")
            @PathVariable UUID skillId
    ) {
        manageSkillsPort.deleteSkill(skillId);
        return ResponseEntity.noContent().build();
    }

}
