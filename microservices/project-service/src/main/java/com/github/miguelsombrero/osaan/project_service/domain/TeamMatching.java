package com.github.miguelsombrero.osaan.project_service.domain;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.Set;
import java.util.stream.IntStream;

/**
 * Finds the teams that meet a demand: at most the demanded number of people who cover it, of whom nobody can
 * be left out. Teams where everyone has time come first, then the smallest, then the highest sum of each
 * competence's best rating, then names in Finnish order.
 *
 * <p>There can be millions of teams, so they are not listed. A member of such a team covers a competence that
 * no other member does, so the members cover different sets of competences. People who cover the same set, with
 * the same ratings and both free or both booked, are interchangeable apart from their names, so only the
 * first {@link #SHOWN} + 1 of each such group can be shown. The search picks groups, and skips every choice
 * that could not beat the teams found already.
 */
public final class TeamMatching {

    public static final int SHOWN = 50;

    private final List<RequiredCompetence> required;
    private final int people;
    private final List<Candidate> ranked;
    private final Map<Integer, List<Group>> groupsByCoverage = new LinkedHashMap<>();

    private TeamMatching(DemandTerms terms, List<Candidate> candidates) {
        Collator finnish = Collator.getInstance(Locale.of("fi"));
        this.required = terms.competences();
        this.people = terms.people();
        this.ranked = candidates.stream()
                .sorted(Comparator.comparing(Candidate::lastName, finnish)
                        .thenComparing(Candidate::firstName, finnish)
                        .thenComparing(Candidate::id))
                .toList();
        group();
    }

    public static Matches find(DemandTerms terms, List<Candidate> candidates) {
        return new TeamMatching(terms, candidates).find();
    }

    /** People with the same coverage, ratings and freeness. Ranks are positions in name order, ascending. */
    private record Group(int coverage, boolean free, int[] ratings, List<Integer> ranks) {

        int total() {
            return Arrays.stream(ratings).sum();
        }
    }

    private record Kind(List<Integer> ratings, boolean free) {
    }

    private record Found(int sum, int[] ranks) {
    }

    private static final Comparator<Found> ORDER = Comparator.<Found>comparingInt(found -> -found.sum())
            .thenComparing(Found::ranks, Arrays::compare);

    /** The best teams of one freeness and size, at most as many as are still missing. */
    private static final class Best {

        private final int capacity;
        private final PriorityQueue<Found> worstFirst = new PriorityQueue<>(ORDER.reversed());

        private Best(int capacity) {
            this.capacity = capacity;
        }

        boolean wouldKeep(Found found) {
            return worstFirst.size() < capacity || ORDER.compare(found, worstFirst.peek()) < 0;
        }

        void add(Found found) {
            worstFirst.add(found);
            if (worstFirst.size() > capacity) {
                worstFirst.poll();
            }
        }
    }

    private void group() {
        Map<Kind, Group> groups = new LinkedHashMap<>();
        for (int rank = 0; rank < ranked.size(); rank++) {
            Candidate candidate = ranked.get(rank);
            int coverage = 0;
            int[] ratings = new int[required.size()];
            for (int i = 0; i < required.size(); i++) {
                int rating = candidate.ratings().getOrDefault(required.get(i).skillId(), 0);
                if (rating >= required.get(i).minimumRating()) {
                    coverage |= 1 << i;
                    ratings[i] = rating;
                }
            }
            if (coverage == 0) {
                continue;
            }
            boolean free = candidate.free() >= Candidate.LEAST_FREE;
            int covered = coverage;
            Group group = groups.computeIfAbsent(
                    new Kind(Arrays.stream(ratings).boxed().toList(), free),
                    kind -> new Group(covered, free, ratings, new ArrayList<>()));
            if (group.ranks().size() <= SHOWN) {
                group.ranks().add(rank);
            }
        }
        groups.values().stream()
                .sorted(Comparator.comparingInt(Group::total).reversed())
                .forEach(group -> groupsByCoverage.computeIfAbsent(group.coverage(), key -> new ArrayList<>()).add(group));
    }

    private Matches find() {
        List<List<Candidate>> teams = new ArrayList<>();
        for (boolean allFree : new boolean[]{true, false}) {
            for (int size = 1; size <= people && teams.size() <= SHOWN; size++) {
                Best best = new Best(SHOWN + 1 - teams.size());
                for (int[] coverages : minimalCovers(size)) {
                    choose(coverages, allFree, new Group[coverages.length], 0, best);
                }
                best.worstFirst.stream()
                        .sorted(ORDER)
                        .forEach(found -> teams.add(Arrays.stream(found.ranks()).mapToObj(ranked::get).toList()));
            }
        }
        boolean more = teams.size() > SHOWN;
        return new Matches(List.copyOf(teams.subList(0, Math.min(SHOWN, teams.size()))), more, unmet());
    }

    private List<RequiredCompetence> unmet() {
        int met = groupsByCoverage.keySet().stream().reduce(0, (all, coverage) -> all | coverage);
        return IntStream.range(0, required.size()).filter(i -> (met & 1 << i) == 0).mapToObj(required::get).toList();
    }

    /** The sets of this many coverages that cover everything, each one covering something no other does. */
    private List<int[]> minimalCovers(int size) {
        List<int[]> covers = new ArrayList<>();
        List<Integer> coverages = groupsByCoverage.keySet().stream().sorted().toList();
        addCovers(coverages, new int[size], 0, 0, covers);
        return covers;
    }

    private void addCovers(List<Integer> coverages, int[] chosen, int count, int from, List<int[]> covers) {
        if (count == chosen.length) {
            int all = 0;
            for (int coverage : chosen) {
                all |= coverage;
            }
            if (all == (1 << required.size()) - 1 && eachAddsSomething(chosen)) {
                covers.add(chosen.clone());
            }
            return;
        }
        for (int i = from; i < coverages.size(); i++) {
            chosen[count] = coverages.get(i);
            addCovers(coverages, chosen, count + 1, i + 1, covers);
        }
    }

    private static boolean eachAddsSomething(int[] chosen) {
        for (int i = 0; i < chosen.length; i++) {
            int others = 0;
            for (int j = 0; j < chosen.length; j++) {
                if (j != i) {
                    others |= chosen[j];
                }
            }
            if ((chosen[i] & ~others) == 0) {
                return false;
            }
        }
        return true;
    }

    private void choose(int[] coverages, boolean allFree, Group[] chosen, int count, Best best) {
        if (count == chosen.length) {
            // Without this the second round would list the all-free teams again
            if (allFree || Arrays.stream(chosen).anyMatch(group -> !group.free())) {
                expand(chosen, best);
            }
            return;
        }
        for (Group group : groupsByCoverage.get(coverages[count])) {
            if (allFree && !group.free()) {
                continue;
            }
            chosen[count] = group;
            Found bound = bound(coverages, allFree, chosen, count + 1);
            if (bound != null && best.wouldKeep(bound)) {
                choose(coverages, allFree, chosen, count + 1, best);
            }
        }
    }

    /** No team of these choices can come before this; null when the other coverages have nobody eligible. */
    private Found bound(int[] coverages, boolean allFree, Group[] chosen, int count) {
        int[] ratings = new int[required.size()];
        int[] ranks = new int[coverages.length];
        for (int i = 0; i < coverages.length; i++) {
            int first = Integer.MAX_VALUE;
            for (Group group : i < count ? List.of(chosen[i]) : groupsByCoverage.get(coverages[i])) {
                if (!allFree || group.free()) {
                    max(ratings, group.ratings());
                    first = Math.min(first, group.ranks().getFirst());
                }
            }
            if (first == Integer.MAX_VALUE) {
                return null;
            }
            ranks[i] = first;
        }
        Arrays.sort(ranks);
        return new Found(Arrays.stream(ratings).sum(), ranks);
    }

    /** Offers the teams of one group per member, in name order, until one is no longer kept. */
    private void expand(Group[] groups, Best best) {
        int[] ratings = new int[required.size()];
        for (Group group : groups) {
            max(ratings, group.ratings());
        }
        int sum = Arrays.stream(ratings).sum();

        record Position(int[] indexes, Found found) {
        }
        PriorityQueue<Position> next = new PriorityQueue<>((a, b) -> ORDER.compare(a.found(), b.found()));
        Set<List<Integer>> seen = new HashSet<>();
        int[] start = new int[groups.length];
        next.add(new Position(start, team(groups, start, sum)));
        while (!next.isEmpty()) {
            Position position = next.poll();
            if (!best.wouldKeep(position.found())) {
                return;
            }
            best.add(position.found());
            for (int i = 0; i < groups.length; i++) {
                int[] indexes = position.indexes().clone();
                indexes[i]++;
                if (indexes[i] < groups[i].ranks().size() && seen.add(Arrays.stream(indexes).boxed().toList())) {
                    next.add(new Position(indexes, team(groups, indexes, sum)));
                }
            }
        }
    }

    private static Found team(Group[] groups, int[] indexes, int sum) {
        int[] ranks = new int[groups.length];
        for (int i = 0; i < groups.length; i++) {
            ranks[i] = groups[i].ranks().get(indexes[i]);
        }
        Arrays.sort(ranks);
        return new Found(sum, ranks);
    }

    private static void max(int[] into, int[] ratings) {
        for (int i = 0; i < into.length; i++) {
            into[i] = Math.max(into[i], ratings[i]);
        }
    }
}
