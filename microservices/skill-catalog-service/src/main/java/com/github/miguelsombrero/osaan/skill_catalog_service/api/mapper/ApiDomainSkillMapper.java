package com.github.miguelsombrero.osaan.skill_catalog_service.api.mapper;

import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.GetSkillsResponse;
import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.GetWaitingSkillsResponse;
import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.SkillDto;
import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.WaitingSkillDto;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.WaitingSkill;
import org.mapstruct.Mapper;
import org.springframework.data.domain.Page;

@Mapper(componentModel = "spring")
public interface ApiDomainSkillMapper {

    SkillDto domainToApi(Skill domain);

    default GetWaitingSkillsResponse waitingToApi(Page<WaitingSkill> page) {
        return new GetWaitingSkillsResponse(
                page.getContent().stream().map(this::waitingToApi).toList(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.isFirst(),
                page.isLast()
        );
    }

    default WaitingSkillDto waitingToApi(WaitingSkill waiting) {
        Skill skill = waiting.skill();
        return new WaitingSkillDto(skill.id(), skill.name(), skill.source(), skill.approved(), waiting.addedAt());
    }

    default GetSkillsResponse domainToApi(Page<Skill> page) {
        return new GetSkillsResponse(
                page.getContent().stream().map(this::domainToApi).toList(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.isFirst(),
                page.isLast()
        );
    }
}