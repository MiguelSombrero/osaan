package com.github.miguelsombrero.osaan.project_service.domain;

import java.util.List;
import java.util.UUID;

public record Project(UUID id, String ownerSubject, ProjectDetails details, List<Member> members) {

    public static final int MAX_MEMBERS = 10;

    public Project {
        members = List.copyOf(members);
    }

    public static void requireRoomFor(int memberCount, int newcomers) {
        if (memberCount + newcomers > MAX_MEMBERS) {
            throw new ProjectFullException();
        }
    }
}
