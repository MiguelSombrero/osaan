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

- One request gives the Projects page, for each of the caller's projects, the
  competences its demand asks for and the number of teams that meet it.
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
  projects.

## Open questions

1. Are the demands a part of `GET /v1/projects`, or a request of their own?
   Proposal: their own, so that home stays fast and the projects show even when
   ratings cannot be read.
2. Is the number counted each time the page opens, or stored and refreshed when
   ratings change? Proposal: counted, as the project page does it, with its time
   measured on the seed data before deciding otherwise.
3. Teams beyond 50 are not listed today. Is "50+" right for the number?
   Proposal: yes.
4. Does the number include teams where someone has nothing free, and teams larger
   than the places left? The project page lists both, the latter marked as not
   fitting. Proposal: yes, so that the numbers agree.

## Acceptance criteria

- [ ] Tests show a project without a demand, one that nobody meets, one with
      teams and one with more than 50, each told apart, with `./mvnw test` in
      `microservices`.
- [ ] A test shows that the number equals the teams that
      `GET /v1/projects/{id}/demand/teams` answers for the same project, with
      `./mvnw verify` in `microservices`.
- [ ] A test shows that ten projects with demands cause no more requests to other
      services than one does, with `./mvnw test` in `microservices`.
- [ ] Tests show that another manager's demands are never answered, and that the
      projects are still listed when ratings cannot be read, with `./mvnw test`
      in `microservices` and `npm test` in `ui/osaan-ui`.
- [ ] `make verify` is green.
