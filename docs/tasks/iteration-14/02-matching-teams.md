# Task 02: Teams that meet a demand

- **Status:** needs-refinement
- **Iteration:** [14](../iteration-14.md)
- **Covers:** DW-2

## Why

The search returns people who meet every condition alone. For Java 4,
Python 4 and Scrum 4 it finds nobody in the seed data, although Sari's
Python and Jari's Java and Scrum cover it together. A demand for several
people needs the search to look at teams.

Teams multiply fast, and what counts as one decides how many there are. On
the ten seeded people, counted on 2026-12-20:

| Demand | Every set of people who cover it | Each member covers a competence of their own | Nobody can be left out |
|---|---|---|---|
| Java 4, Python 4, Scrum 4, at most 3 people | 24 | 9 | 3 |
| Java 4, Docker 4, Agile 4, at most 3 people | 134 | 52 | 4 |
| Java 3, Docker 3, Agile 3, SQL 3, React 3, at most 5 people | 526 | 504 | 13 |

Even under the narrowest reading, five competences that twenty different
people each have give 20⁵, or 3.2 million, teams.

## Scope

- Given the competences of a demand and the most people who may share them,
  the teams that meet it, from one person up to that number.
- Each team comes as one entry with its people, and for each person their
  rating in the competences they meet.
- Ratings are never added up: a competence is met by one member at the
  minimum or above.
- A set order, and an answer whose size and time stay bounded however many
  people have the skills.
- A demand for one person returns exactly the people today's search returns.

## Constraints

- The PO's four examples in [the iteration](../iteration-14.md#decided-before-refinement)
  are test cases.
- Today's search and its order stay as they are for Find talent.
- For managers only, as the search is.

## Open questions

1. **What is a team?** This decides the whole feature. For example 4 on the
   seed data:
   - **Nobody can be left out** (recommended), 3 teams: Jari and Sari,
     Emilia and Sari, Petri and Sari. Everyone listed is needed, and it is
     the rule behind example 2, where a second person has nothing to add. No
     team of three shows here, as two people always suffice.
   - **Each member covers a competence of their own**, 9 teams: the three
     above and six of three people, such as Aleksi for Java, Sari for Python
     and Jari for Scrum. It is the closest to the PO's "three persons that
     every one has different skill", and it shows larger teams when a
     smaller one would do.
   - **Every set of people who cover it**, 24 teams, most with someone who
     adds nothing.
2. **In what order, and how many?** Recommended: fewest people first, then
   the highest sum of ratings in the demanded competences, then names, and
   the best 50 with a note that there are more. Should larger teams come
   first instead, since the owner asked for up to three?
3. **Do people without free time count?** A person at 100% elsewhere cannot
   join above 0%. Recommended: show them, with how much of each person is
   free, and put teams where everyone has some free first. Hiding them would
   also hide that the only Python expert is booked. The alternative leaves
   out anyone with nothing free.
4. **Do people already in the project count?** Recommended: no. The PO
   describes a demand as whom the project "wants to recruit", so teams
   consist of new people only. The other reading lets a member's Java count,
   so that the demand asks only for what is missing.
5. **Can the owner appear in a team?** Recommended: yes, as anyone else.
   Today's search does not leave the caller out either.
6. **Where is it computed?** Recommended: in competence-profile-service,
   which holds every rating, as a search that takes the number of people.
   The free share belongs to whoever owns allocations
   ([iteration 13 task 01](../iteration-13/01-projects-and-owners.md)), so
   questions 3 and 4 decide whether it needs that service's answer before it
   can order and cut the list.

## Acceptance criteria

- [ ] One set of cases holds the PO's examples 1, 3 and 4, two people with
      Java 2 who do not make Java 4, and a person who covers everything
      alone, and gives the teams agreed in question 1, with `./mvnw test` in
      `microservices`.
- [ ] A test shows that a demand for one person returns the same people as
      today's search, with `./mvnw test` in `microservices`.
- [ ] A test on PostgreSQL with 200 people, 40 of them for each of five
      skills, answers a demand for five people with the agreed number of
      teams in under two seconds, with `./mvnw verify` in `microservices`.
- [ ] `make verify` is green.
