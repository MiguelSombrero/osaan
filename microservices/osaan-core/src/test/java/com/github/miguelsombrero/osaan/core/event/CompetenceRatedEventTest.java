package com.github.miguelsombrero.osaan.core.event;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import static org.assertj.core.api.Assertions.assertThat;

class CompetenceRatedEventTest {

    // A message from a release before the event listed the skills is still on a queue during a rollout
    @Test
    void deserialize_messageWithoutTheSkills_listsTheOneSkillItNames() {
        ObjectNode payload = (ObjectNode) CompetenceRatedEventExample.load().payload().deepCopy();
        payload.remove("skills");

        CompetenceRatedEvent event = JsonMapper.builder().build()
                .treeToValue(payload, CompetenceRatedEvent.class);

        assertThat(event.skills()).containsExactly(
                new CompetenceRatedEvent.RatedSkill(event.skillId(), "Java", 4));
    }
}
