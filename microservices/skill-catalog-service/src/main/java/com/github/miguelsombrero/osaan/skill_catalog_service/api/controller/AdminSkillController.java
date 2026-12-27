package com.github.miguelsombrero.osaan.skill_catalog_service.api.controller;

import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.ApproveSkillRequest;
import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.CreateSkillRequest;
import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.GetWaitingSkillsResponse;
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
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.Authentication;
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
    public ResponseEntity<SkillDto> createSkill(@Valid @RequestBody CreateSkillRequest skill) {
        Skill created = manageSkillsPort.createSkill(skill.name());
        SkillDto dto = apiMapper.domainToApi(created);
        URI location = URI.create("/v1/admin/skills/" + dto.getId());
        return ResponseEntity.created(location).body(dto);
    }

    @GetMapping("/waiting")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @Operation(summary = "Get waiting skills", description = "Get the skills waiting for a decision, oldest first")
    public GetWaitingSkillsResponse getWaitingSkills(
            @Parameter(description = "Page number, from 0") @RequestParam(defaultValue = "0") @Min(0) int page,
            @Parameter(description = "Skills on a page") @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size
    ) {
        return apiMapper.waitingToApi(manageSkillsPort.getWaitingSkills(PageRequest.of(page, size)));
    }

    @PostMapping("/{skillId}/approval")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "404", description = "Not Found")
    @ApiResponse(responseCode = "409", description = "Another skill has the edited name, or the skill is already "
            + "approved, in which case the type is urn:osaan:problem:skill-already-approved")
    @Operation(summary = "Approve skill", description = "Approves a waiting skill, with its name as it is or edited")
    public SkillDto approveSkill(
            @PathVariable UUID skillId,
            @Valid @RequestBody ApproveSkillRequest request,
            @Parameter(hidden = true) Authentication admin
    ) {
        return apiMapper.domainToApi(manageSkillsPort.approveSkill(skillId, request.name(), admin.getName()));
    }

    @PostMapping("/{skillId}/rejection")
    @ApiResponse(responseCode = "204", description = "No Content")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "409", description = "The skill is already approved; the type is "
            + "urn:osaan:problem:skill-already-approved")
    @Operation(summary = "Reject skill", description = "Removes a waiting skill from the catalogue and from "
            + "everyone's competences. Repeating it succeeds")
    public ResponseEntity<Void> rejectSkill(
            @PathVariable UUID skillId,
            @Parameter(hidden = true) Authentication admin
    ) {
        manageSkillsPort.rejectSkill(skillId, admin.getName());
        return ResponseEntity.noContent().build();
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
