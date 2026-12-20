package com.github.miguelsombrero.osaan.project_service.application;

import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import com.github.miguelsombrero.osaan.project_service.domain.Project;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectDetails;
import com.github.miguelsombrero.osaan.project_service.domain.ProjectRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ProjectService {

    private final ProjectRepository repository;

    public Project create(String ownerSubject, ProjectDetails details) {
        return repository.create(ownerSubject, details);
    }

    public List<Project> list(String ownerSubject) {
        return repository.findByOwner(ownerSubject);
    }

    public Project get(UUID id, String ownerSubject) {
        return repository.find(id, ownerSubject).orElseThrow(ProjectService::notFound);
    }

    public Project edit(UUID id, String ownerSubject, ProjectDetails details) {
        return repository.update(id, ownerSubject, details).orElseThrow(ProjectService::notFound);
    }

    public void delete(UUID id, String ownerSubject) {
        if (!repository.delete(id, ownerSubject)) {
            throw notFound();
        }
    }

    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("Project not found");
    }
}
