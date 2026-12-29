package com.github.miguelsombrero.osaan.competence_matching_service.application.service;

import com.github.miguelsombrero.osaan.core.exception.UnknownSkillException;
import com.github.miguelsombrero.osaan.competence_matching_service.application.model.SubscriptionDetail;
import com.github.miguelsombrero.osaan.competence_matching_service.application.port.SkillCatalogPort;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.Subscription;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.entity.SubscriptionCondition;
import com.github.miguelsombrero.osaan.competence_matching_service.domain.repository.SubscriptionRepository;
import com.github.miguelsombrero.osaan.core.exception.ResourceNotFoundException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ManageSubscriptionsServiceTest {

    private static final String USER_ID = "11111111-2222-3333-4444-555555555555";
    private static final String EMAIL = "anna.korhonen@example.com";
    private static final UUID SUB_ID = UUID.fromString("c4a6f97b-2d51-49c7-8a7e-5f2d9a1e34b8");
    private static final UUID JAVA_ID = UUID.fromString("e8b2d4f6-1a3c-4d5e-9f70-2c4a6b8d0e12");
    private static final UUID DOCKER_ID = UUID.fromString("7c3f9a10-5b2e-4d86-b1a4-0e9d6c8f2a53");
    private static final UUID GONE_ID = UUID.fromString("a3f8c2de-4b19-4f7d-9c72-6a0f4b1d93c5");

    @Mock
    private SubscriptionRepository repository;

    @Mock
    private SkillCatalogPort skillCatalog;

    @InjectMocks
    private ManageSubscriptionsService service;

    @Test
    void createSubscription_catalogSkills_savesThemInOrderWithTheUserAndShowsTheCatalogNames() {
        when(skillCatalog.findSkillName(JAVA_ID)).thenReturn(Optional.of("Java"));
        when(skillCatalog.findSkillName(DOCKER_ID)).thenReturn(Optional.of("Docker"));
        List<SubscriptionCondition> conditions = List.of(
                new SubscriptionCondition(JAVA_ID, 4), new SubscriptionCondition(DOCKER_ID, 3));
        Subscription saved = new Subscription(SUB_ID, USER_ID, EMAIL, conditions, Instant.now());
        when(repository.save(any(Subscription.class))).thenReturn(saved);

        SubscriptionDetail result = service.createSubscription(USER_ID, EMAIL, conditions);

        assertThat(result).isEqualTo(new SubscriptionDetail(saved, List.of(
                new SubscriptionDetail.Condition(JAVA_ID, "Java", 4),
                new SubscriptionDetail.Condition(DOCKER_ID, "Docker", 3))));
        ArgumentCaptor<Subscription> captor = ArgumentCaptor.forClass(Subscription.class);
        verify(repository).save(captor.capture());
        Subscription persisted = captor.getValue();
        assertThat(persisted.getId()).isNull();
        assertThat(persisted.getUserId()).isEqualTo(USER_ID);
        assertThat(persisted.getEmail()).isEqualTo(EMAIL);
        assertThat(persisted.getConditions()).isEqualTo(conditions);
        assertThat(persisted.getCreatedAt()).isNotNull();
    }

    @Test
    void createSubscription_storesTheTokensAddressOnTheUsersOtherSubscriptionsFirst() {
        when(skillCatalog.findSkillName(JAVA_ID)).thenReturn(Optional.of("Java"));
        List<SubscriptionCondition> conditions = List.of(new SubscriptionCondition(JAVA_ID, 4));
        when(repository.save(any(Subscription.class)))
                .thenReturn(new Subscription(SUB_ID, USER_ID, EMAIL, conditions, Instant.now()));

        service.createSubscription(USER_ID, EMAIL, conditions);

        InOrder order = inOrder(repository);
        order.verify(repository).updateEmailByUserId(USER_ID, EMAIL);
        order.verify(repository).save(any(Subscription.class));
    }

    @Test
    void createSubscription_oneConditionSkillTheCatalogLacks_isRefusedAndSavesNothing() {
        when(skillCatalog.findSkillName(JAVA_ID)).thenReturn(Optional.of("Java"));
        when(skillCatalog.findSkillName(GONE_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.createSubscription(USER_ID, EMAIL,
                List.of(new SubscriptionCondition(JAVA_ID, 3), new SubscriptionCondition(GONE_ID, 3))))
                .isInstanceOfSatisfying(UnknownSkillException.class, error ->
                        assertThat(error.missingSkillIds()).containsExactly(GONE_ID));

        verifyNoInteractions(repository);
    }

    @Test
    void createSubscription_fiveConditionsAtTheEdgeRatings_areAccepted() {
        List<SubscriptionCondition> conditions = IntStream.rangeClosed(1, 5)
                .mapToObj(i -> new SubscriptionCondition(UUID.randomUUID(), i)).toList();
        when(skillCatalog.findSkillName(any())).thenReturn(Optional.of("Skill"));
        when(repository.save(any(Subscription.class)))
                .thenReturn(new Subscription(SUB_ID, USER_ID, EMAIL, conditions, Instant.now()));

        assertThat(service.createSubscription(USER_ID, EMAIL, conditions).conditions()).hasSize(5);
    }

    @Test
    void createSubscription_noConditions_isRefused() {
        assertThatThrownBy(() -> service.createSubscription(USER_ID, EMAIL, List.of()))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repository, skillCatalog);
    }

    @Test
    void createSubscription_sixConditions_isRefused() {
        List<SubscriptionCondition> six = IntStream.range(0, 6)
                .mapToObj(i -> new SubscriptionCondition(UUID.randomUUID(), 3)).toList();

        assertThatThrownBy(() -> service.createSubscription(USER_ID, EMAIL, six))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repository, skillCatalog);
    }

    @Test
    void createSubscription_aSkillListedTwice_isRefused() {
        assertThatThrownBy(() -> service.createSubscription(USER_ID, EMAIL,
                List.of(new SubscriptionCondition(JAVA_ID, 3), new SubscriptionCondition(JAVA_ID, 5))))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repository, skillCatalog);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 6})
    void createSubscription_ratingOutsideOneToFive_isRefused(int rating) {
        assertThatThrownBy(() -> service.createSubscription(USER_ID, EMAIL,
                List.of(new SubscriptionCondition(JAVA_ID, rating))))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(repository, skillCatalog);
    }

    // The user changed their address in Keycloak since they subscribed: the token has the current one
    @Test
    void getSubscriptions_emailOfTheTokenDiffers_storesItBeforeReading() {
        when(repository.findByUserId(USER_ID)).thenReturn(List.of());

        service.getSubscriptions(USER_ID, "new.address@example.com");

        InOrder order = inOrder(repository);
        order.verify(repository).updateEmailByUserId(USER_ID, "new.address@example.com");
        order.verify(repository).findByUserId(USER_ID);
    }

    @Test
    void getSubscriptions_tokenWithoutEmail_keepsTheStoredEmail() {
        when(repository.findByUserId(USER_ID)).thenReturn(List.of());

        service.getSubscriptions(USER_ID, null);

        verify(repository, never()).updateEmailByUserId(any(), any());
    }

    @Test
    void getSubscriptions_showsCurrentSkillNamesWithOneLookupPerSkill() {
        Subscription first = new Subscription(UUID.randomUUID(), USER_ID, EMAIL,
                List.of(new SubscriptionCondition(JAVA_ID, 3), new SubscriptionCondition(DOCKER_ID, 4)), Instant.now());
        Subscription second = new Subscription(UUID.randomUUID(), USER_ID, EMAIL,
                List.of(new SubscriptionCondition(JAVA_ID, 5)), Instant.now());
        when(repository.findByUserId(USER_ID)).thenReturn(List.of(first, second));
        when(skillCatalog.findSkillName(JAVA_ID)).thenReturn(Optional.of("Java"));
        when(skillCatalog.findSkillName(DOCKER_ID)).thenReturn(Optional.of("Docker"));

        assertThat(service.getSubscriptions(USER_ID, EMAIL)).containsExactly(
                new SubscriptionDetail(first, List.of(
                        new SubscriptionDetail.Condition(JAVA_ID, "Java", 3),
                        new SubscriptionDetail.Condition(DOCKER_ID, "Docker", 4))),
                new SubscriptionDetail(second, List.of(new SubscriptionDetail.Condition(JAVA_ID, "Java", 5))));

        verify(skillCatalog, times(1)).findSkillName(JAVA_ID);
    }

    // The skill's SkillDeletedEvent has not been handled yet
    @Test
    void getSubscriptions_aConditionSkillDeletedFromTheCatalog_leavesTheWholeSubscriptionOut() {
        Subscription kept = new Subscription(UUID.randomUUID(), USER_ID, EMAIL,
                List.of(new SubscriptionCondition(JAVA_ID, 3)), Instant.now());
        Subscription orphan = new Subscription(UUID.randomUUID(), USER_ID, EMAIL,
                List.of(new SubscriptionCondition(JAVA_ID, 3), new SubscriptionCondition(GONE_ID, 3)), Instant.now());
        when(repository.findByUserId(USER_ID)).thenReturn(List.of(orphan, kept));
        when(skillCatalog.findSkillName(JAVA_ID)).thenReturn(Optional.of("Java"));
        when(skillCatalog.findSkillName(GONE_ID)).thenReturn(Optional.empty());

        assertThat(service.getSubscriptions(USER_ID, EMAIL)).containsExactly(
                new SubscriptionDetail(kept, List.of(new SubscriptionDetail.Condition(JAVA_ID, "Java", 3))));
    }

    @Test
    void deleteSubscription_existingForUser_delegatesToRepository() {
        when(repository.deleteByIdAndUserId(SUB_ID, USER_ID)).thenReturn(1);

        service.deleteSubscription(USER_ID, SUB_ID);

        verify(repository).deleteByIdAndUserId(SUB_ID, USER_ID);
    }

    @Test
    void deleteSubscription_notOwnedOrMissing_throwsResourceNotFound() {
        when(repository.deleteByIdAndUserId(SUB_ID, USER_ID)).thenReturn(0);

        assertThatThrownBy(() -> service.deleteSubscription(USER_ID, SUB_ID))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("Subscription not found");
    }
}
