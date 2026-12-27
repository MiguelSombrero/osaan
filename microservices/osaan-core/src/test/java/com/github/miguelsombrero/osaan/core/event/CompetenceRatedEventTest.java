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
        payload.remove("changes");
        payload.put("skillId", "e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12");
        payload.put("skillName", "Java");
        payload.put("rating", 4);
        payload.remove("skills");

        CompetenceRatedEvent event = JsonMapper.builder().build()
                .treeToValue(payload, CompetenceRatedEvent.class);

        assertThat(event.skills()).containsExactly(
                new CompetenceRatedEvent.RatedSkill(event.changes().getFirst().skillId(), "Java", 4));
    }
}
