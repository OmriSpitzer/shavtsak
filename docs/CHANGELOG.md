# Changelog

Planned versions, in build order. Check an item when that implementation is done. Only these versions are listed.

## Version 0.1

UI frontend. Vite, with stubs for logic.

- [x] Scaffold `app/` with React, Vite, and TypeScript.
- [x] Hebrew UI. Direction is `rtl`. Language is `he`.
- [x] A viewport whose shorter side is above 720px shows "האפליקציה זמינה למשתמשים בנייד בלבד" and does not open the scheduler.
- [x] `userContext`, `uiContext`, and `interfaceContext` load from a stub payload.
- [x] Use a `Loader` component, `loadContext`, and `LoadingPage` while a page loads.
- [x] Entry asks for `u_id` or `m_id`. The loader is the only screen until the stub payload arrives.
- [x] A failed stub entry stays on the loader with a Hebrew retry.
- [x] After load, the schedule is on screen. Allowed actions sit on the visual right. The panel starts open, and a hamburger at its top left can close it. The main frame follows the route for the chosen page.
- [x] Stub modals for personal settings, the user's schedule, a schedule change, type 1 management, Excel import, jobs, transition hours, a schedule run, and type 2 approval.
- [x] An action the stub user's type cannot perform is absent from the list.
- [x] The last stub payload stays on screen when a later stub action fails. Waiting and failure are Hebrew.
- [x] No API, MongoDB, or Redis.

## Version 0.2

Implement the server for the current app. No scheduling algorithm. Scheduling is random for now. Entry accepts every user. Writes stay type 3. Assign and use the current `db/` and `routes/` folders. `redis/` holds the Redis connection.

- [ ] TypeScript HTTP API on the current app. `db/` and `routes/` are assigned and used.
- [x] Scaffold `shared/` types and point the client at them.
- [x] JSON over HTTP. Paths stay English. Errors return a stable code and a Hebrew message.
- [ ] Entry with `u_id` or `m_id` accepts all types and returns an authentication id plus one payload.
- [ ] Keep users, jobs, transition hours, assignments, and the action log in memory.
- [ ] Type 3 writes: users, Excel import, day status, jobs, transition hours, a schedule request, and approve or remove type 2.
- [ ] Issue an authentication id in memory, keep the current and previous id, and rotate it on a fixed interval.
- [ ] Append each save and schedule request to the action log. Apply it only when the id matches. Do not edit a log row.
- [ ] A schedule run assigns a random type 1 member to each slot. A slot with nobody left stays empty.
- [ ] The client calls the API: one payload at entry, then small retries that send the authentication id.
- [ ] `redis/` connects to Redis. `SCHEDULE_CHECK_MS` in config is 5 minutes. On that interval the server checks the latest schedule-change id. A different id replaces the Redis schedule everyone sees with the schedule that was received.
- [ ] Health reports the API.

## Version 0.3

MongoDB connections.

- [ ] Connect the server to MongoDB. The client does not connect.
- [ ] Collections: `users`, `jobs`, `transitionHours`, `assignments`, `actionLog`.
- [ ] Indexes: unique `u_id`, unique `m_id`, unique job + day + slot, action log by time.
- [ ] Read and write those collections in place of the in-memory store.
- [ ] Load fictional seed data.
- [ ] Health reports MongoDB.

## Version 0.4

Redis cache connection.

- [ ] Connect the server to Redis. The client does not connect.
- [ ] Store the session after entry by `u_id` or `m_id`.
- [ ] Store the current and previous authentication id.
- [ ] Cache the published schedule.
- [ ] Lock a schedule run while it writes, with a TTL.
- [ ] Rebuild an empty Redis from MongoDB.
- [ ] Health reports Redis.

## Version 0.5

Full implementation for type 1 and type 2.

- [ ] Type 1 can change personal settings and view the schedule and their own schedule.
- [ ] Type 1 settings do not change rank, status, weight, qualifications, or type.
- [ ] Type 2 can do everything type 1 can do.
- [ ] Type 2 can file a schedule change, manage type 1 users, import Excel, and save the transition-hours option.
- [ ] Excel rows of name, `u_id`, and `m_id` become type 1 users. A repeated id updates the name.
- [ ] An imported user is scheduled only after rank and day status exist.
- [ ] The payload matches the type: schedule, jobs, and impact. Type 2 and type 3 also receive the roster, requests, and transition hours.
- [ ] Each user sees their own impact. Type 2 and type 3 see that impact for every type 1 user.
- [ ] An action the user's type cannot perform is absent from the list, and the API refuses it.
- [ ] Only type 1 users are placed on jobs.
- [ ] Scheduling stays random until version 0.6.

## Version 0.6

Algorithm implementation.

- [ ] Add one pure eligibility function in `shared/`, with no database access.
- [ ] The client uses that function when choosing a member. The server runs it again before every write.
- [ ] Rank is inside the job's minimum and maximum, inclusive, compared by sort order.
- [ ] Every required qualification is already achieved. A job with no qualifications skips that check.
- [ ] A miluim day can be assigned. Any other home day cannot. The home day after miluim can be assigned only through the latest hour. The first miluim day after home starts at or after the minimum hour.
- [ ] A member already on an overlapping job that day and time is refused.
- [ ] Expand each job into day slots. Give the slot to the eligible member furthest below the mean. A higher weight breaks a tie. Hebrew name order breaks a remaining tie.
- [ ] The same inputs produce the same schedule. A slot nobody can fill stays empty.
- [ ] Store the eligibility snapshot on the assignment. Do not rewrite it when the user changes later.
- [ ] Remove random scheduling.
