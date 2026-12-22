# Task 02: Teams that meet a demand

- **Status:** needs-refinement
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-2

## Why

The search returns people who meet every condition alone. For Java 4,
Python 4 and Scrum 4 it finds nobody in the seed data, although Sari's
Python and Jari's Java and Scrum cover it together. A demand for several
people needs the search to look at teams.

Teams multiply fast. On the ten seeded people a demand for five competences
at 3 has 526 sets of people who cover it, and 13 where nobody can be left
out. Even so, five competences that twenty different people each have give
20⁵, or 3.2 million, such teams.

## Scope

- For a demand of the caller's project, the teams that meet it, from one
  person up to the demanded number.
- Each team comes as one entry with its people, and for each person their
  rating in the competences they meet and how much of them is free.
- For a demand no team meets, which of its competences nobody outside the
  project has at the minimum.
- A set order, and an answer whose size and time stay bounded however many
  people have the skills.

## Constraints

- [Task 01](01-project-demands.md) has merged.
- The PO's four examples in [the iteration](../iteration-14.md#decided-before-refinement)
  are test cases. Ratings are never added up: a competence is met by one
  member at the minimum or above.
- **A team is a set of people who cover the demand and of whom nobody can be
  left out.** The PO chose, 2026-12-22, "Nobody can be left out". For
  example 4 on the seed data that is Jari and Sari, Emilia and Sari, and
  Petri and Sari.
- **Teams consist of new people.** The PO chose, 2026-12-22, "No, new people
  only": the project's members are in no team, and their competences meet
  nothing. The owner can be in a team, as they can join a project
  ([iteration 13 task 03](../iteration-13/03-employees-and-allocations.md#constraints)).
- **Booked people show.** The PO chose, 2026-12-22, "Show, free teams
  first". The order is:
  1. teams where everyone has at least 10% free,
  2. fewest people,
  3. the highest sum, over the demanded competences, of the best rating in
     the team,
  4. names, by the Finnish order search uses.
- **The first 50 teams in that order, and whether there are more.** They are
  the first 50 of all teams, not of those found before a limit stopped the
  search.
- project-service computes the teams, because the order needs the members
  and allocations it owns. competence-profile-service gives it, to managers
  only and in one request, the ratings of everyone who meets at least one of
  the competences. When either that service or employee-service cannot be
  reached, the answer is 503 and never a shorter list.
- The rule takes competences, a number of people and candidates, and does
  not read a stored demand itself: a direction of
  [task 03](03-demands-in-the-ui.md) may look for teams before saving one.
- Today's search and its order stay as they are for Find talent.

## Open questions

**None.**

## Acceptance criteria

- [ ] One set of cases holds the PO's examples 1, 3 and 4, two people with
      Java 2 who do not make Java 4, and a person who covers everything
      alone and is in no larger team, with `./mvnw test` in `microservices`.
- [ ] A test with the seed data's people and allocations gives, for example
      4 in an empty project, Petri and Sari, then Emilia and Sari, then Jari
      and Sari, who is last as Jari is at 100%, with `./mvnw test` in
      `microservices`.
- [ ] A test shows a project's member is in none of its teams, and that a
      demand no team meets names the competences nobody outside the project
      has, one that only a member has included, with `./mvnw test` in
      `microservices`.
- [ ] A test shows that a demand for one person in an empty project gives
      the people today's search gives for the same conditions, with
      `./mvnw test` in `microservices`.
- [ ] A test compares the bounded answer with every team, computed the
      simple way, on cases with more than 50 teams, and gets the same first
      50 in the same order, with `./mvnw test` in `microservices`.
- [ ] A test on PostgreSQL with 200 people, 40 different ones for each of
      five skills, answers a demand for five people with 50 teams and a note
      of more in under two seconds, with `./mvnw verify` in `microservices`.
- [ ] A test shows a plain user gets 403 from both services and another
      manager 404 on the teams, with `./mvnw test` in `microservices`.
- [ ] `docs/architecture.md` lists project-service's call to
      competence-profile-service, and its Key decisions say why teams are
      computed there.
- [ ] `make verify` is green.
