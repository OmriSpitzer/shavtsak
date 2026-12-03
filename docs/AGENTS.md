# Agents

Military job scheduler (שבצ״ק) for one unit. Hebrew, right to left, phone only. Type 2 and type 3 define jobs for specific days. Type 1, type 2, and type 3 members are scheduled by rank range, achieved qualifications, and home or miluim status.

This file wins on agent scope. `ARCHITECTURE.md` wins on system shape. When they diverge, update both in the same change.

Do not change comments already created.

## Docs

Three user types share one mobile scheduler. Type 1 edits personal settings and views the schedule. The schedule page is a week calendar. Choosing a day lists that day's assignments, or says there are none. Type 2 also files schedule changes, manages type 1 users, imports Excel, and creates the transition-hours option. Type 3 also approves a type 1 user as type 2, or removes that approval. Fairness keeps job counts near the mean. The assignment weight breaks ties and defaults to 1. Each user sees their impact. Entry by `u_id` or `m_id` loads everything for that user once. A loader covers the wait.

| Doc | Purpose |
| --- | --- |
| `docs/AGENTS.md` | Agent scope and boundaries |
| `docs/ARCHITECTURE.md` | System shape: users, scheduling, data, mobile UI, weak network |
| `docs/CHANGELOG.md` | Versions 0.1–0.6, each with an implementation checklist |

## Stack

Each piece serves scheduling. Nothing else gets added unless the user asks.

| Piece | Scheduling use |
| --- | --- |
| React, Vite, TypeScript, Tailwind | Mobile Hebrew UI. `userContext`, `uiContext`, `interfaceContext`, `errorContext`, `loadContext` |
| Node.js, TypeScript | Entry payload, eligibility on every write, fairness-then-weight schedule |
| `shared` | Types and one pure eligibility function. No database access |
| MongoDB | Users, jobs, assignments, action log of saves and requests |
| Redis | Session, current and previous authentication id, schedule cache, schedule lock |

The client reaches data only through the API. A cold Redis is rebuilt from MongoDB.

## Boundaries

- UI text is Hebrew and right to left. Code, paths, collections, and docs stay English.
- A viewport whose shorter side is above 720px sets the mobile-only error. `ErrorPage` is the only screen, and the scheduler stays closed.
- Entry accepts `u_id` or `m_id`. `LoadingPage` is the only screen until the stub payload arrives. A failed entry stays on the loader with a Hebrew retry.
- Ranks, low to high: חייל, מ״כ, סמל, מ״מ, רס״פ, מ״פ, סמ״פ, סמג״ד, מג״ד. Jobs set a minimum and a maximum in that order. Scheduling compares the catalog rank id.
- A required qualification must already be achieved. A home day is not assigned, except the home day after miluim, and only through the home maximum work time. The first miluim day after home starts at or after the miluim minimum work time. Both times are clock times. The schedule start and end dates bound the period, and a user's home is a start date and an end date. Type 1, type 2, and type 3 users are placed.
- Eligibility is one shared function. The server runs it again before saving.
- Fairness is first: move the member furthest below the mean. The assignment weight decides a tie and defaults to 1. Done assignments stay and count toward that mean. Impact is visible to that user.
- Saves and schedule requests go to the action log and match the current or previous authentication id.
- Type 2 and type 3 can add one assignment from a job, change its assignee, or delete it. Empty seats are blue. Type 3 is the only user who can approve or remove type 2.
- Fixtures and Excel samples are fictional. One unit. No payroll and no live updates.
- Assignment snapshots stay as written when a user changes later.

## Change

Read `ARCHITECTURE.md` before editing behavior. Record notable changes in `CHANGELOG.md`. Change the smallest set of files that finishes the request. Keep the shared eligibility check, the server check, and the Hebrew UI in agreement.

## Done

Hebrew mobile behavior, one entry payload under a loader, the server rejects a schedule the client must block, job counts follow the mean and then the weight, and the action log accepts only a current or previous authentication id.
