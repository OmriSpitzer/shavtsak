# Scheduler

A run builds new assignments for open seats on the three days named by each member’s status. Finished assignments stay and already count on טבלת צדק. The same objects also check a seat when someone adds or changes an assignment by hand.

## Objects

```mermaid
classDiagram
  class SchedulerInput {
    users
    jobs
    ranks
    doneAssignments
  }
  class Scheduler {
    create()
  }
  class Member {
    three-day horizon
    presence intervals
    job counts
    occupied spans
  }
  class Opening {
    job, day, slot
    clock range
    rank and qualifications
    fairness job
  }
  class Eligibility {
    isAllowed()
  }
  class Fairness {
    rank()
  }
  class AssignmentManager {
    insert()
    change()
    remove()
    blockedNames()
  }

  SchedulerInput --> Scheduler : feeds
  Scheduler --> Member : builds
  Scheduler --> Opening : builds
  Scheduler --> Eligibility : asks
  Scheduler --> Fairness : asks
  Eligibility --> Member
  Eligibility --> Opening
  Fairness --> Member
  AssignmentManager --> Member : one user
  AssignmentManager --> Opening : one seat
  AssignmentManager --> Eligibility : same check
```

`Member` is one person who can be scheduled. The horizon is the calendar date of `status_timestamp` and the two days after it. Presence on each of those days comes from the stored status: home is empty, miluim is the whole day, go starts at the stored hour, return ends at the stored hour. Job counts and occupied spans start empty and grow as seats are credited.

`Opening` is one empty seat: one job, one day, one slot. Its range is that day’s start and end clock. An end at or before the start runs into the next day.

`Eligibility` allows a member onto an opening when the range is valid, the member is free and present for the whole range, the day is in their horizon, their rank sits inside the job’s bounds, they hold every required qualification, and a break-required shift keeps `HOURS_AFTER_ASSIGNMENT` (8 hours) from the neighboring shifts.

`Fairness` orders the members who may take the seat. The cohort is everyone in miluim who can do that fairness job. The seat goes to the eligible member furthest below that cohort’s mean count. A matching gap prefers the member whose rest to neighboring shifts is closest to 8 hours, then a higher weight, then Hebrew name.

## Creation

`Scheduler.create` is the run. It turns the input into members and openings, then fills openings one seat at a time.

```mermaid
flowchart TD
  input["SchedulerInput<br/>users, jobs, ranks, finished assignments"]
  ranks["rank name to level"]
  members["Member for each user with a catalog rank"]
  horizon["horizon: union of every member's three days"]
  openings["Opening for each empty seat whose day is in the horizon"]
  map["availability map<br/>fairness job to members in miluim who can do it"]
  credit["credit each finished assignment onto its member"]
  scarce["scarcity: how many members Eligibility allows on each opening"]
  sort["sort openings: fewer eligible members, then earlier day, earlier start, Hebrew job name, slot"]
  fill["fill"]
  out["new assignments<br/>finished rows stay"]

  input --> ranks --> members
  members --> horizon --> openings
  input --> openings
  members --> map
  members --> credit
  input --> credit
  openings --> scarce --> sort --> fill
  map --> fill
  credit --> fill
  fill --> out
```

Each member’s three days are fixed by `DEFAULT_HORIZON`. A user with no catalog rank, or no `status_timestamp`, never becomes a member. A job day outside the horizon is left as it is. A seat already present in the finished assignments is not opened. The run opens seats up to the mission minimum. Seats between the minimum and the maximum are left for a hand add. A day that already has the minimum gets no new seats, and people above the minimum stay.

Scarcity is counted before anyone is placed, against the spans already credited from finished work. Scarce seats go first so a member who is one of the few who can do a job is still free for it.

### Filling one opening

```mermaid
flowchart TD
  seat["next Opening"]
  range{"range is a real clock span"}
  skip["skip the seat"]
  cohort["members on this fairness job"]
  allowed["Eligibility.isAllowed and duty status miluim"]
  order["Fairness.rank"]
  reserve["drop a member who is the only person left for a later open seat"]
  starve["drop a member whose placement would empty a later seat that still has someone"]
  pool["remaining order, or the wider order when the filter removes everyone"]
  bias{"mission is על בסיס סיור שירד"}
  morning["take the next member from the סיור block that just ended"]
  first["first member in the order"]
  place["credit the member: job count, occupied span"]
  remember{"job name starts with סיור -"}
  rememberYes["remember the member for a later על בסיס סיור שירד seat"]
  emit["emit the assignment"]
  empty["leave the seat empty"]

  seat --> range
  range -->|no| skip
  range -->|yes| cohort --> allowed --> order --> reserve --> starve --> pool --> bias
  bias -->|yes| morning
  bias -->|no| first
  morning -->|found| place
  morning -->|none| first
  first -->|someone| place
  first -->|nobody| empty
  place --> remember
  remember -->|yes| rememberYes --> emit
  remember -->|no| emit
```

A mission marked על בסיס סיור שירד is filled after the other seats. Its bias list is the סיור block that ended most recently before it starts. Finished סיור rows count, and so does anyone this run just placed on סיור - בוקר, סיור - צהריים, or סיור - לילה. Rest is disregarded for that choice. Rank, qualifications, and presence still apply. If nobody from that patrol can sit, the seat uses the normal fairness pick.

After the pass, seats nobody could take stay empty. Repair moves a generated assignment onto an empty seat only when someone else can refill the seat that move opens. A move is kept only when both seats end up filled. The loop stops when a pass fills nothing, and it never runs more passes than the number of holes it started with. Finished assignments are not moved. A seat marked על בסיס סיור שירד is not moved by repair.

`place` writes a `ScheduledAssignment`: member, job, day, slot, and a snapshot of rank, qualifications, day status, and weight. `Scheduler.create` returns only those new rows.

## Hand edits

`AssignmentManager` uses the same `Member`, `Opening`, and `Eligibility` for one seat at a time. It loads users, missions, ranks, and stored assignments, builds the member, credits that member’s other assignments, and refuses the edit when the day has reached the mission maximum, the member is already on that mission that day, or `isAllowed` fails. Hand edits call `isAllowed` with rest disregarded. Rest is checked only when the scheduler fills a seat. `blockedNames` is that check across the roster. `remove` deletes the stored row. `retime` stores a start and end on that assignment and checks `isAllowed` against that range. Hours equal to the mission are left unset, so the seat keeps the mission clock. Other seats of the mission are unchanged. Credit of a stored assignment uses its own hours when they are set.
