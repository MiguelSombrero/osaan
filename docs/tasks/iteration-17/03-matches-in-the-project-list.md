# Task 03: The project list tells demands and their matches

- **Status:** needs-refinement
- **Iteration:** [17](../iteration-17.md)
- **Covers:** DW-3

## Why

A manager learns whether a project's demand can be met only by opening the
project. `GET /v1/projects` says nothing about demands, and the demand and its
teams are two more requests for each project. With many projects the Projects
page would send dozens of them.

## Scope

- One request of its own gives the Projects page, for each of the caller's
  projects, the competences its demand asks for and the number of teams that meet
  it.
- The number is that of the project page's list of teams: same rules, same
  people left out, and a sign that there are more than are counted.
- A project without a demand is told apart from one whose demand nobody meets.
- A service that does not answer never hides the projects themselves. It is
  told apart from zero matches.
- osaan-ui's backend passes the answer on. What the page shows is
  [task 04](04-projects-page-look.md).

## Constraints

- PO, 2027-01-02: a match is a team ("Sopivat tiimit"), so the number equals the
  project page's. For a demand for one person, that is the number of people.
- Teams are found as [iteration 14 task 02](../iteration-14/02-matching-teams.md)
  decided, and the project page does not change.
- Home reads the same project list and shows no demands. It does not get slower.
- The number of requests to other services does not grow with the number of
  projects, other than by splitting one that has over 100 ids or conditions.
- **Demands are a request of their own, counted when asked** (PO, 2027-01-02:
  "Oma pyyntö, lasketaan heti"). `GET /v1/projects` does not change. Counting is
  cheap: at refinement 20 demands for five competences among 200 people took under
  50 ms, so the time goes to the calls to other services.
- **It answers in full or with 503** (PO, 2027-01-02: "Yksi ilmoitus sivulla"),
  as the project page's teams do, and never with some of the numbers missing.
- It counts to 50 and says whether there are more, which the page shows as "50+"
  (PO, 2027-01-02: "Kaikki käy"). Teams with someone who has nothing free, and
  teams larger than the places left, count too, as the project page lists them.
- competence-profile-service's `GET /v1/competences/holders` takes at most five
  conditions today, one demand's worth. Its limit rises to 100. The limit of five
  stays in Find talent's search and in subscriptions.
- Two demands can ask for one skill at different minimums. The ratings are read
  once, and each demand applies its own minimum.
- A demand with a skill that is no longer in the catalogue is removed when read
  here, as [iteration 14 task 01](../iteration-14/01-project-demands.md#constraints)
  decided.

## Open questions

**None.**

## Acceptance criteria

- [ ] Tests show a project without a demand, one that nobody meets, one with
      teams and one with more than 50, each told apart, with `./mvnw test` in
      `microservices`.
- [ ] A test shows that the number equals the teams that
      `GET /v1/projects/{id}/demand/teams` answers for the same project, with
      `./mvnw verify` in `microservices`.
- [ ] A test shows that ten projects with demands cause no more requests to other
      services than one does, with `./mvnw test` in `microservices`.
- [ ] A test shows that two projects that ask for one skill at different minimums
      each get their own number, with `./mvnw test` in `microservices`.
- [ ] Tests show that `/v1/competences/holders` takes 100 conditions and refuses
      101, and that search still refuses six, with `./mvnw test` in
      `microservices`.
- [ ] A test on PostgreSQL with ten projects, each with a demand for five people,
      and 200 people answers in under two seconds, with `./mvnw verify` in
      `microservices`.
- [ ] Tests show that another manager's demands are never answered, and that the
      answer is 503 when ratings, names or skills cannot be read, with `./mvnw test`
      in `microservices` and `npm test` in `ui/osaan-ui`.
- [ ] `make verify` is green.
