# Architecture

Shavtsak (שבצ״ק) is a Hebrew, right-to-left military job scheduler for one unit. It runs on a phone. A type 2 or type 3 user defines jobs for selected weekdays between a start date and an end date. The scheduler fills those jobs with all types of members whose rank, qualifications, and home or miluim status allow it. Fairness comes first: job counts stay as close to the mean as possible. A weight breaks ties. Every user can see their own impact.

This document is the target shape. The application is not built yet.

## Stack

| Layer | Choice | Role |
| --- | --- | --- |
| UI | React, Vite, TypeScript, Tailwind | Mobile Hebrew UI. Three contexts hold session, screen state, and loaded data |
| API | Node.js, TypeScript | Entry, one payload, logged saves and requests, scheduling |
| Primary store | MongoDB | Users, jobs, assignments, action log |
| Fast store | Redis | Session, rotating authentication id, published schedule, schedule lock |

Shared TypeScript types and the pure eligibility check are imported by the client and the server.

```
shavtsak/
  app/             React + Vite + Tailwind. contexts: user, ui, interface, error, load
  server/          Node.js HTTP API
  shared/          Types and pure eligibility. No database access
  docs/            Architecture, agent rules, changelog
```

The client talks only to the API. The server is the only process that uses MongoDB or Redis.

```
Phone browser (Hebrew, RTL)
    │  one payload at entry, then small logged writes
    ▼
Node.js API
    ├── MongoDB    users, jobs, assignments, action log
    └── Redis      session, authentication id, schedule cache, lock
```

## Weak network

Wi-Fi at the unit may be slow or may drop. The client asks for everything that user needs once, at entry. Until that payload arrives, the only screen is a loader. There is no partial board.

- The payload is stored on the device. If a later request fails, the last payload stays on screen.
- A failed entry stays on the loader with a Hebrew retry.
- A save or a schedule request sends only that change, includes the current authentication id, and is safe to retry. The screen shows waiting or failure in Hebrew.
- Hashed static files stay in the browser cache.
- Reads happen at entry and when the user retries. The app has no polling and no live socket.
- Choosing a member uses the shared eligibility check on the device.

## Users

Entry is the first page. The person submits either `u_id` or `m_id`. A match opens a session and returns the payload for that user type. Ranks are separate from these types.

| Type | Can                                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Change their own settings. View the schedule and their schedule                                                                                            |
| 2    | Everything type 1 can do. File a schedule change. Manage type 1 users, including home or miluim, rank, and qualifications. Import users from Excel. Create the transition-hours option |
| 3    | Everything type 2 can do. Approve a type 1 user as type 2, or remove that approval so they return to type 1                                                |

Type 1 settings do not change rank, status, qualifications, or type. Type 2 and type 3 set those. Type 1, type 2, and type 3 users are placed on jobs. Type 2 can update and delete a type 1 user. Type 2 cannot update or delete a type 2 user. Type 3 can update and delete every user, and cannot delete the signed-in user.

A viewport whose shorter side is above 720px sets one Hebrew sentence on `errorContext`, "האפליקציה זמינה למשתמשים בנייד בלבד". `ErrorPage` is the only screen, and the scheduler does not open. Phone portrait and phone landscape stay available and show the login page.

## Authentication and log

After entry, the server issues an authentication id and rotates it on a fixed interval. Redis keeps the current id and the previous id, so a slow retry still matches.

Every save and every schedule request is appended to the MongoDB action log with that id. The server applies the change only when the id matches the current or previous id for the session. The log row is kept. It is not edited.

## Domain

### User

- Hebrew name
- `u_id` and `m_id`, both unique
- Type 1, 2, or 3
- Rank
- Achieved qualifications
- For each day in the period, a status of home (בית) or miluim (מילואים), set by type 2 or 3
- Home stretches, each with a start date and an end date. The algorithm uses these dates for home.

Seed data and Excel samples are fictional.

### Rank

Catalog order, low to high: חייל, מ״כ, סמל, מ״מ, רס״פ, מ״פ, סמ״פ, סמג״ד, מג״ד. A job's minimum and maximum use this order. Scheduling compares the catalog rank id, and more than one name can share that id. Screens show the Hebrew name.

### Job

Created by type 2 or type 3. A job runs on the selected weekdays between a start date and an end date. Each matching day is scheduled on its own, and each slot on that day is handled by a member. A shift may finish the next day when the end hour is at or before the start hour.

- Hebrew name
- Start date and end date
- Weekdays, any of Sunday through Saturday
- Required number of members that day
- Start hour and end hour, on a quarter hour (00, 15, 30, or 45), the same on each selected day
- Minimum rank and maximum rank
- Required qualifications, if any. Each one is the Hebrew name from the qualifications collection

### Eligibility

All of these are required. The shared function and the server use the same check.

- The person is in the system.
- Their rank is between the job's minimum and maximum, inclusive.
- Every required qualification is one they have achieved. A job with no qualifications skips this check.
- Their status on that day is miluim, except the home day immediately after a miluim day. Any other home day is not assigned. The first day of the period has no previous day, so a home day then is not assigned.
- On the first miluim day after a home day, the job starts at or after the miluim minimum work time. On the home day after a miluim day, the job ends at or before the home maximum work time. Both values are clock times, not dates. A job that crosses either time is refused. With no option saved, the first miluim day has no minimum work time and every home day is refused.
- The job's day is inside the schedule start date and end date, and inside that user's home stretch when the day is home.
- They are not already on another job that overlaps that day and time.

### Transition hours

Created by type 2 or type 3. One record for the unit. The algorithm uses it as the schedule window.

- Start date and end date of the schedule.
- Home maximum work time. A clock time, not a date. On a member's home day after a miluim day, the member is not assigned after this time. Slots that end at or before that time may be filled. Later home days stay empty.
- Miluim minimum work time. A clock time, not a date. On a member's first miluim day after a home day, the member is not assigned before this time.

The previous day is the previous day in the period. These times apply to every member.

## Schedule

1. Expand each job into slots: one set per selected weekday inside the start and end dates, with the required number of members.
2. Keep only members who pass eligibility.
3. Give the slot to the eligible member furthest below the current mean job count.
4. When two members are equally far from the mean, the higher assignment weight wins. That weight is stored on the assignment and defaults to 1.
5. When the assignment weight is also equal, Hebrew name order decides, so the same inputs produce the same schedule.
6. Update the counts and repeat. A slot nobody can fill stays empty.

Done assignments stay in place and count toward the mean. The scheduler fills the other slots, then stores those assignments.

The assignment weight does not pull a member ahead of someone further below the mean. Each user sees their own impact: job count, the mean, the assignment weight, and the gap from the mean. Type 2 and type 3 also see that impact for every type 1 user.

## MongoDB

| Collection | Contents |
| --- | --- |
| `militaryRanks` | Hebrew name, English name, numeric `rank_id`. MongoDB assigns the id. Several ranks can share one `rank_id` |
| `qualifications` | Hebrew name and English name. MongoDB assigns the id. Both names are unique |
| `users` | Name, `u_id`, `m_id`, type, rank, qualifications, day status, home start and end dates |
| `jobs` | Start date, end date, weekdays, required members, start hour, end hour, min rank, max rank, qualifications, require break |
| `transitionHours` | Schedule start and end dates, home maximum work time, miluim minimum work time |
| `assignments` | Member, job, day, slot, eligibility snapshot (weight defaults to 1), done |
| `actionLog` | Saves and requests, with the authentication id |

Indexes: unique military-rank Hebrew name, unique military-rank English name, unique qualification Hebrew name, unique qualification English name, unique `u_id`, unique `m_id`, unique assignment key of job + day + slot, action log by time.

`api/db/scripts/run_seed.js` inserts every JSON file in `api/db/seed`. `api/db/scripts/empty_db.js` deletes the documents in every collection. `api/db/scripts/init_db.js` empties the database, then inserts the seeds.

An assignment is done when a user has it and the current time is at or after its end. A shift whose end hour is at or before its start hour ends the next day. Type 2 and type 3 can add one assignment from a job, change its assignee, or delete it. The job, day, and hours stay in place when the assignee changes. Empty seats are shown in blue.

## Redis

MongoDB is the source of truth. An empty Redis is rebuilt from it.

- Session after entry by `u_id` or `m_id`
- Current and previous authentication id
- Cache of the published schedule
- Lock while a schedule run writes, with a TTL

## API

JSON over HTTP. Paths stay English. User-facing text is Hebrew. Errors return a stable code and a Hebrew message.

- Enter with `u_id` or `m_id`, and receive the authentication id plus the payload
- Type 1 settings
- Type 2 and 3: users, Excel import, day status, jobs, the transition-hours option, schedule run, schedule request
- Type 3: approve type 2, or remove that approval
- Health: API, MongoDB, Redis

Excel import reads the first sheet. The header starts with `name`, `u_id`, `m_id`, and `rank`. Every later header cell is one qualification cell, so the header width sets how many qualification values a row can hold. Empty qualification cells are skipped. A new row becomes a type 1 user. A repeated `u_id` or `m_id` updates that user's name, ids, rank, and qualifications, and leaves type, day status, and home stretches as they are. Rank and qualifications must already exist. An imported user is scheduled only after rank and day status exist. Type 2 can import or update type 1 users. Type 3 can import or update every user.

## App

The app is a mobile Hebrew interface. Direction is `rtl`, language is `he`. The schedule page is a week calendar of the signed-in user's assignments. Choosing a day lists that day's assignments, or אין שיבוצים when that day has none. ניהול שיבוצים uses the same day list under a month calendar.

Five React contexts own the app state. `userContext`, `uiContext`, and `interfaceContext` load from one stub payload until entry calls the API.

| Context | Holds |
| --- | --- |
| `userContext` | The signed-in user, type, `u_id`, `m_id`, and the current authentication id |
| `uiContext` | The mobile gate, the loader flag, and which action modal is open |
| `interfaceContext` | The entry payload: schedule, jobs, and impact. Type 2 and 3 also receive the roster, requests, and the transition-hours option |
| `errorContext` | The current error message. When it is set, `ErrorPage` is the only screen |
| `loadContext` | The entry load. `LoadingPage` is the only screen while the stub payload is on the way, and after a failed entry it keeps the loader with a Hebrew retry |

The first page is the login page. It asks for `u_id` or `m_id`. After the payload loads, `ראשי` is the main frame and it shows the schedule, with the average, the weight, and the number of activities under the title. Allowed actions sit in a panel on the visual right. The panel starts open. A small black hamburger at its top left closes it and opens it again, and each click turns the icon 90 degrees. Choosing an action shows its stub section on the page, below the title, in a column. An action the user's type cannot perform is absent from the list, and the API still refuses it. A later stub action that fails leaves the last payload on screen. Waiting and failure are Hebrew.

## Out of scope

One unit. No payroll, no attendance, and no real-time updates. No weapons, operational orders, or a native app. No second set of eligibility rules in the UI.
