package com.github.miguelsombrero.osaan.project_service.domain;

import com.github.miguelsombrero.osaan.core.event.ConditionCases;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

class TeamMatchingTest {

    private static final UUID JAVA = skill(1);
    private static final UUID PYTHON = skill(2);
    private static final UUID SCRUM = skill(3);

    // The seeded people who have Java, Python or Scrum, with the allocations of the example projects
    private static final Candidate ANNA = person(1, "Anna", "Korhonen", 0, Map.of(JAVA, 3));
    private static final Candidate MIKKO = person(2, "Mikko", "Virtanen", 0, Map.of(PYTHON, 2));
    private static final Candidate LIISA = person(3, "Liisa", "Laine", 0, Map.of(JAVA, 1, PYTHON, 2));
    private static final Candidate JARI = person(4, "Jari", "Mäkinen", 100, Map.of(JAVA, 4, PYTHON, 3, SCRUM, 4));
    private static final Candidate SARI = person(5, "Sari", "Niemi", 0, Map.of(PYTHON, 4));
    private static final Candidate ALEKSI = person(6, "Aleksi", "Järvinen", 0, Map.of(JAVA, 5));
    private static final Candidate TIMO = person(8, "Timo", "Heikkinen", 100, Map.of(JAVA, 2));
    private static final Candidate EMILIA = person(9, "Emilia", "Salonen", 0, Map.of(JAVA, 5, SCRUM, 4));
    private static final Candidate PETRI = person(10, "Petri", "Leinonen", 0, Map.of(JAVA, 4, PYTHON, 2, SCRUM, 5));
    private static final List<Candidate> SEEDED =
            List.of(ANNA, MIKKO, LIISA, JARI, SARI, ALEKSI, TIMO, EMILIA, PETRI);

    @Test
    void find_oneCompetenceForOnePerson_givesEveryoneWhoHasItAtTheMinimum() {
        Matches matches = TeamMatching.find(terms(1, at(JAVA, 4)), SEEDED);

        assertThat(names(matches)).containsExactly("Aleksi", "Emilia", "Petri", "Jari");
        assertThat(matches.more()).isFalse();
        assertThat(matches.unmet()).isEmpty();
    }

    @Test
    void find_twoCompetencesForOnePerson_givesOnlyThoseWithBoth() {
        Candidate both = person(19, "Bea", "Both", 0, Map.of(JAVA, 4, PYTHON, 4));
        List<Candidate> people = Stream.concat(SEEDED.stream(), Stream.of(both)).toList();

        Matches matches = TeamMatching.find(terms(1, at(JAVA, 4), at(PYTHON, 4)), people);

        assertThat(names(matches)).containsExactly("Bea");
    }

    @Test
    void find_threeCompetencesForThreePeople_givesEveryTeamOfWhomNobodyCanBeLeftOut() {
        Matches matches = TeamMatching.find(terms(3, at(JAVA, 4), at(PYTHON, 4), at(SCRUM, 4)), SEEDED);

        // Jari has 100% booked, so the team with him is last
        assertThat(names(matches)).containsExactly("Petri+Sari", "Sari+Emilia", "Jari+Sari");
    }

    // The cases today's search and the subscription matcher run too, so that one person meets a demand
    // exactly when they meet the same conditions there
    @ParameterizedTest
    @MethodSource("sharedCases")
    void find_demandForOnePerson_findsThemExactlyWhenTheSearchWould(ConditionCases testCase) {
        Map<String, UUID> skills = new HashMap<>();
        Map<UUID, Integer> ratings = new HashMap<>();
        testCase.ratings().forEach((skill, rating) ->
                ratings.put(skills.computeIfAbsent(skill, key -> UUID.randomUUID()), rating));
        List<RequiredCompetence> required = testCase.conditions().stream()
                .map(c -> at(skills.computeIfAbsent(c.skill(), key -> UUID.randomUUID()), c.minRating()))
                .toList();

        Matches matches = TeamMatching.find(new DemandTerms(required, 1), List.of(person(1, "A", "B", 100, ratings)));

        assertThat(!matches.teams().isEmpty()).isEqualTo(testCase.meets());
    }

    static List<ConditionCases> sharedCases() {
        return ConditionCases.load();
    }

    @Test
    void find_twoPeopleWithRatingTwo_doNotMakeAFour() {
        List<Candidate> twos = List.of(TIMO, person(20, "Tiina", "Aho", 0, Map.of(JAVA, 2)));

        Matches matches = TeamMatching.find(terms(1, at(JAVA, 4)), twos);

        assertThat(matches.teams()).isEmpty();
        assertThat(matches.unmet()).containsExactly(at(JAVA, 4));
    }

    @Test
    void find_personWhoCoversEverythingAlone_isInNoLargerTeam() {
        Candidate all = person(21, "Aino", "Aalto", 0, Map.of(JAVA, 4, PYTHON, 4));

        Matches matches = TeamMatching.find(terms(2, at(JAVA, 4), at(PYTHON, 4)), List.of(all, ALEKSI, SARI));

        assertThat(names(matches)).containsExactly("Aino", "Aleksi+Sari");
    }

    @Test
    void find_namesDifferingInFinnishOrder_putsAAfterZ() {
        Candidate zeta = person(22, "Zeta", "Zorro", 0, Map.of(JAVA, 4));
        Candidate aaland = person(23, "Åke", "Åberg", 0, Map.of(JAVA, 4));

        Matches matches = TeamMatching.find(terms(1, at(JAVA, 4)), List.of(aaland, zeta));

        assertThat(names(matches)).containsExactly("Zeta", "Åke");
    }

    @Test
    void find_someoneWithLessThanTenPercentFree_comesAfterEveryFreeTeam() {
        Candidate full = person(24, "Full", "Aaa", 100, Map.of(JAVA, 5));
        Candidate barely = person(25, "Barely", "Zzz", 90, Map.of(JAVA, 4));

        Matches matches = TeamMatching.find(terms(1, at(JAVA, 4)), List.of(full, barely));

        assertThat(names(matches)).containsExactly("Barely", "Full");
    }

    @ParameterizedTest
    @CsvSource({"50, false", "51, true"})
    void find_asManyEqualPeopleAsShownOrOneMore_saysWhetherThereAreMore(int count, boolean more) {
        List<Candidate> people = IntStream.range(0, count)
                .mapToObj(i -> person(100 + i, "F", "L" + i, 0, Map.of(JAVA, 4)))
                .toList();

        Matches matches = TeamMatching.find(terms(1, at(JAVA, 4)), people);

        assertThat(matches.teams()).hasSize(50);
        assertThat(matches.more()).isEqualTo(more);
    }

    // The generated groups are small; here the first fifty come from deep inside two large ones
    @Test
    void find_twoLargeGroups_answersTheirPairsInNameOrder() {
        List<Candidate> people = IntStream.range(0, 40)
                .mapToObj(i -> person(100 + i, "F", "L" + (char) ('A' + i * 7 % 40), 0, Map.of(skill(i % 2 + 1), 4)))
                .toList();
        DemandTerms terms = terms(2, at(JAVA, 4), at(PYTHON, 4));

        Matches matches = TeamMatching.find(terms, people);

        assertThat(matches.teams().stream().map(team -> team.stream().map(Candidate::id).toList()))
                .containsExactlyElementsOf(everyTeam(terms, people).subList(0, 50));
    }

    private record Generated(DemandTerms terms, List<Candidate> people) {
    }

    private static final int GENERATED_CASES = 400;

    // Few names and ratings, so that teams tie on every key
    private static Generated generate(int seed) {
        Random random = new Random(seed);
        int competences = 1 + random.nextInt(5);
        List<RequiredCompetence> required = IntStream.rangeClosed(1, competences)
                .mapToObj(i -> at(skill(i), 1 + random.nextInt(4)))
                .toList();
        DemandTerms terms = new DemandTerms(required, 1 + random.nextInt(competences));
        List<Candidate> people = IntStream.range(0, 5 + random.nextInt(30))
                .mapToObj(i -> person(100 + i, "F" + random.nextInt(4), "L" + random.nextInt(6),
                        random.nextInt(4) == 0 ? 100 : 0, ratings(random, competences)))
                .toList();
        return new Generated(terms, people);
    }

    @Test
    void find_generatedPeople_answersTheFirstFiftyOfEveryTeam() {
        int casesWithMore = 0;
        for (int seed = 0; seed < GENERATED_CASES; seed++) {
            Generated generated = generate(seed);

            Matches matches = TeamMatching.find(generated.terms(), generated.people());

            List<List<UUID>> every = everyTeam(generated.terms(), generated.people());
            assertThat(matches.teams().stream().map(team -> team.stream().map(Candidate::id).toList()))
                    .as("seed %d", seed)
                    .containsExactlyElementsOf(every.subList(0, Math.min(50, every.size())));
            assertThat(matches.more()).as("seed %d", seed).isEqualTo(every.size() > 50);
            casesWithMore += every.size() > 50 ? 1 : 0;
        }

        assertThat(casesWithMore).isGreaterThan(30);
    }

    private static Map<UUID, Integer> ratings(Random random, int competences) {
        return IntStream.rangeClosed(1, competences)
                .filter(i -> random.nextInt(3) == 0)
                .boxed()
                .collect(Collectors.toMap(TeamMatchingTest::skill, i -> 1 + random.nextInt(5)));
    }

    /** Every subset of at most the demanded size, kept when it covers the demand and nobody can be left out. */
    private static List<List<UUID>> everyTeam(DemandTerms terms, List<Candidate> people) {
        Collator finnish = Collator.getInstance(Locale.of("fi"));
        List<Candidate> byName = people.stream()
                .sorted(Comparator.comparing(Candidate::lastName, finnish)
                        .thenComparing(Candidate::firstName, finnish)
                        .thenComparing(Candidate::id))
                .toList();
        List<int[]> teams = new ArrayList<>();
        subsets(terms, byName, new int[terms.people()], 0, 0, teams);
        Comparator<int[]> order = Comparator.<int[]>comparingInt(t -> allFree(byName, t) ? 0 : 1)
                .thenComparingInt(t -> t.length)
                .thenComparingInt(t -> -sum(terms, byName, t))
                .thenComparing(Arrays::compare);
        return teams.stream().sorted(order)
                .map(t -> Arrays.stream(t).mapToObj(i -> byName.get(i).id()).toList())
                .toList();
    }

    private static void subsets(DemandTerms terms, List<Candidate> people, int[] chosen, int size, int from,
            List<int[]> teams) {
        if (size > 0 && covers(terms, people, chosen, size, -1)
                && IntStream.range(0, size).noneMatch(left -> covers(terms, people, chosen, size, left))) {
            teams.add(Arrays.copyOf(chosen, size));
        }
        if (size == chosen.length) {
            return;
        }
        for (int i = from; i < people.size(); i++) {
            chosen[size] = i;
            subsets(terms, people, chosen, size + 1, i + 1, teams);
        }
    }

    private static boolean covers(DemandTerms terms, List<Candidate> people, int[] chosen, int size, int without) {
        return terms.competences().stream().allMatch(required -> IntStream.range(0, size)
                .filter(i -> i != without)
                .anyMatch(i -> people.get(chosen[i]).ratings().getOrDefault(required.skillId(), 0)
                        >= required.minimumRating()));
    }

    private static boolean allFree(List<Candidate> people, int[] team) {
        return Arrays.stream(team).allMatch(i -> people.get(i).free() >= 10);
    }

    private static int sum(DemandTerms terms, List<Candidate> people, int[] team) {
        return terms.competences().stream().mapToInt(required -> Arrays.stream(team)
                .map(i -> people.get(i).ratings().getOrDefault(required.skillId(), 0))
                .max().orElse(0)).sum();
    }

    private static List<String> names(Matches matches) {
        return matches.teams().stream()
                .map(team -> team.stream().map(Candidate::firstName).collect(Collectors.joining("+")))
                .toList();
    }

    private static UUID skill(int number) {
        return new UUID(1, number);
    }

    private static RequiredCompetence at(UUID skill, int minimum) {
        return new RequiredCompetence(skill, minimum);
    }

    private static DemandTerms terms(int people, RequiredCompetence... competences) {
        return new DemandTerms(List.of(competences), people);
    }

    private static Candidate person(int number, String first, String last, int allocated, Map<UUID, Integer> ratings) {
        return new Candidate(new UUID(0, number), first, last, 100 - allocated, ratings);
    }
}
