package com.github.miguelsombrero.osaan.competence_profile_service.api.controller;

import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.ColleagueProfileResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceHolderResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.RecentRatingResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceDto;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.CompetenceRequest;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.RatingHistoryDto;
import com.github.miguelsombrero.osaan.competence_profile_service.api.mapper.ApiDomainCompetenceMapper;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.ProfileResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.EmployeeCompetencesResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.api.dto.EmployeeSearchResultResponse;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ManageOwnProfilePort;
import com.github.miguelsombrero.osaan.competence_profile_service.application.port.ReadCompetencesPort;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.Competence;
import com.github.miguelsombrero.osaan.competence_profile_service.domain.entity.SkillCondition;
import com.github.miguelsombrero.osaan.core.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping(value = "/v1/competences")
@SecurityRequirement(name = "bearer")
@Tag(name = "Competences", description = "REST API for operations on competences")
@RequiredArgsConstructor
class CompetenceController {

    private static final String CONDITION_PATTERN = "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}:[1-5]$";
    private static final String UNAVAILABLE = "employee-service or skill-catalog-service did not answer in time";

    private final ManageOwnProfilePort ownProfile;
    private final ReadCompetencesPort competences;
    private final ApiDomainCompetenceMapper mapper;
    private final RoleHierarchy roles;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @ApiResponse(responseCode = "201", description = "Created")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "404", description = "Unknown skill (urn:osaan:problem:unknown-skill) with missingSkillIds, or resource not found")
    @ApiResponse(responseCode = "409", description = "The employee was created by another request just now")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    @Operation(summary = "Create Competences", description = "Creates new competences for the authenticated user")
    public List<CompetenceDto> createCompetences(
            @Parameter(hidden = true) AuthenticatedUser user,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(content = @Content(
                    array = @ArraySchema(minItems = 1, maxItems = 100, schema = @Schema(implementation = CompetenceRequest.class))))
            @RequestBody @Size(min = 1, max = 100) List<@NotNull @Valid CompetenceRequest> requested) {
        List<Competence> toSave = requested.stream().map(mapper::toDomain).toList();
        return ownProfile.saveCompetences(user, toSave).stream().map(mapper::toDto).toList();
    }

    @GetMapping
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    @Operation(summary = "Get Competence Profile", description = "Returns the authenticated user's competence profile")
    public ProfileResponse getProfile(@Parameter(hidden = true) AuthenticatedUser user) {
        return mapper.toResponse(ownProfile.getProfile(user));
    }

    @GetMapping("/employees")
    @Operation(summary = "Read competencies for up to twenty employees, for managers")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid employee IDs")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    public List<EmployeeCompetencesResponse> getEmployeeCompetences(
            @RequestParam @Size(min = 1, max = 20) List<UUID> employeeIds) {
        return competences.getEmployeeCompetences(employeeIds).stream().map(mapper::toResponse).toList();
    }

    @GetMapping("/employees/{employeeId}")
    @Operation(summary = "Read a colleague's profile", description = "Name, email and competences, "
            + "for any signed-in user")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid employee ID")
    @ApiResponse(responseCode = "404", description = "Not Found")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    public ColleagueProfileResponse getColleagueProfile(@PathVariable UUID employeeId) {
        return mapper.toResponse(competences.getColleagueProfile(employeeId));
    }

    @GetMapping("/employees/{employeeId}/history")
    @Operation(summary = "Read how an employee's ratings have changed", description = "For the employee and for "
            + "managers. One entry a day at most, oldest first")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Invalid employee ID")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    public List<RatingHistoryDto> getRatingHistory(
            @Parameter(hidden = true) AuthenticatedUser user,
            @Parameter(hidden = true) Authentication authentication,
            @PathVariable UUID employeeId) {
        return competences.getRatingHistory(user, isManager(authentication), employeeId).stream()
                .map(mapper::toDto)
                .toList();
    }

    @GetMapping("/recent")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    @Operation(summary = "Get Recent Ratings", description = "Returns the latest ratings of other employees, newest first")
    public List<RecentRatingResponse> getRecentRatings(@Parameter(hidden = true) AuthenticatedUser user) {
        return competences.getRecentRatings(user).stream().map(mapper::toResponse).toList();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @ApiResponse(responseCode = "204", description = "No Content")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "404", description = "Not Found")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    @Operation(summary = "Delete Competence", description = "Deletes a competence from the authenticated user's profile")
    public void deleteCompetence(@Parameter(hidden = true) AuthenticatedUser user, @PathVariable UUID id) {
        ownProfile.deleteCompetence(user, id);
    }

    @PatchMapping("/{id}")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "404", description = "Unknown skill (urn:osaan:problem:unknown-skill) with missingSkillIds, or resource not found")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    @Operation(summary = "Update Competence Rating", description = "Updates the rating of a competence in the authenticated user's profile")
    public CompetenceDto updateCompetenceRating(
            @Parameter(hidden = true) AuthenticatedUser user,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateRatingRequest request) {
        return mapper.toDto(ownProfile.updateCompetenceRating(user, id, request.rating()));
    }

    private record UpdateRatingRequest(@Min(1) @Max(5) int rating) {}

    @GetMapping("/search")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @ApiResponse(responseCode = "503", description = UNAVAILABLE)
    @Operation(summary = "Search Competences", description = "Finds the employees who meet every condition, "
            + "best score first. A person's score is the sum of their ratings in the conditions' skills")
    public List<EmployeeSearchResultResponse> search(
            @Parameter(in = ParameterIn.QUERY, required = true,
                    array = @ArraySchema(minItems = 1, maxItems = 5, schema = @Schema(type = "string",
                            pattern = CONDITION_PATTERN, example = "bbbbbbbb-0000-0000-0000-000000000001:4")),
                    description = "One to five conditions, each a catalogue skill's id and a minimum rating from 1 to 5,"
                            + " as <skillId>:<minRating>. A skill appears once.")
            @RequestParam("condition") @Size(min = 1, max = 5) List<@Pattern(regexp = CONDITION_PATTERN) String> conditions) {
        return competences.search(conditions.stream().map(CompetenceController::toCondition).toList())
                .stream().map(mapper::toResponse).toList();
    }

    @GetMapping("/holders")
    @ApiResponse(responseCode = "200", description = "OK")
    @ApiResponse(responseCode = "400", description = "Bad Request")
    @Operation(summary = "Read who meets any of the conditions, for managers", description = "Everyone with a rating of at "
            + "least the minimum in one of the skills, with the ratings that do, in no set order")
    public List<CompetenceHolderResponse> getHolders(
            @Parameter(in = ParameterIn.QUERY, required = true,
                    array = @ArraySchema(minItems = 1, maxItems = 5, schema = @Schema(type = "string",
                            pattern = CONDITION_PATTERN, example = "bbbbbbbb-0000-0000-0000-000000000001:4")),
                    description = "One to five conditions, each <skillId>:<minRating>. A skill appears once.")
            @RequestParam("condition") @Size(min = 1, max = 5) List<@Pattern(regexp = CONDITION_PATTERN) String> conditions) {
        return competences.holders(conditions.stream().map(CompetenceController::toCondition).toList()).stream().map(mapper::toResponse).toList();
    }

    // An admin is a manager: only the hierarchy says so
    private boolean isManager(Authentication authentication) {
        return roles.getReachableGrantedAuthorities(authentication.getAuthorities()).stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch("ROLE_MANAGER"::equals);
    }

    private static SkillCondition toCondition(String condition) {
        String[] parts = condition.split(":");
        return new SkillCondition(UUID.fromString(parts[0]), Integer.parseInt(parts[1]));
    }
}
