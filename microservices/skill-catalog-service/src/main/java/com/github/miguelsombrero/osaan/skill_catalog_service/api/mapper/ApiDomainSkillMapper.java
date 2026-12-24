package com.github.miguelsombrero.osaan.skill_catalog_service.api.mapper;

import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.GetSkillsResponse;
import com.github.miguelsombrero.osaan.skill_catalog_service.api.dto.SkillDto;
import com.github.miguelsombrero.osaan.skill_catalog_service.domain.entity.Skill;
import org.mapstruct.Mapper;
import org.springframework.data.domain.Page;

@Mapper(componentModel = "spring")
public interface ApiDomainSkillMapper {

    SkillDto domainToApi(Skill domain);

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