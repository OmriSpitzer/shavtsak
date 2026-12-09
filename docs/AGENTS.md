# Agents

Military job scheduler (שבצ״ק) for one unit. Hebrew, right to left. Any screen size. Members are scheduled by rank range, achieved qualifications, and home or miluim status.

This file wins on agent scope. `ARCHITECTURE.md` wins on system shape. When they diverge, update both in the same change.

Do not change comments already created.

## Docs

One scheduler for the unit. ניהול שיבוצים opens on today and tomorrow. Arrows move that window. A mission with an assignee is light green, and a mission with none is light red. The selected mission is a darker shade, and neighboring bars keep a small gap. שינוי and מחיקה are available once a mission is selected. יצירת שיבוץ runs on the first click. A panel on the right lists that day's missions, and choosing one opens a compact detail row under the name. Fairness keeps job counts near the mean. The assignment weight breaks ties and defaults to 1. Each user sees their impact. Entry by name loads everything for that user once. A loader covers the wait.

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
| MongoDB | Users, jobs, assignments |

The client reaches data only through the API. ניהול משימות creates, updates, and deletes a mission through the missions routes. Deleting a mission also deletes its assignments.

## Boundaries

- UI text is Hebrew and right to left. Code, paths, collections, and docs stay English.
- Any viewport opens the app. A wide screen does not set an error and does not close the scheduler.
- Entry accepts a unique name. `LoadingPage` is the only screen until the stub payload arrives. A failed entry stays on the loader with a Hebrew retry.
- Ranks, low to high: חייל, מפקד, סמל, מ״מ, רס״פ, מ״פ, סמ״פ, סמג״ד, מג״ד. Jobs set a minimum and a maximum in that order. Scheduling compares the catalog rank id.
- A required qualification must already be achieved. A home day is not assigned, except the home day after miluim, and only through the home maximum work time. The first miluim day after home starts at or after the miluim minimum work time. Both times are clock times. The schedule start and end dates bound the period. A person with a rank is placed.
- Eligibility is one shared function. The server runs it again before saving.
- Fairness is first: move the member furthest below the mean. The assignment weight decides a tie and defaults to 1. Done assignments stay and count toward that mean. Impact is visible to that user.
- Anyone can add one assignment from a job, change its assignee, or delete it. Empty seats are blue.
- Fixtures and Excel samples are fictional. One unit. No payroll and no live updates.
- Assignment snapshots stay as written when a user changes later.

## Change

Read `ARCHITECTURE.md` before editing behavior. Record notable changes in `CHANGELOG.md`. Change the smallest set of files that finishes the request. Keep the shared eligibility check, the server check, and the Hebrew UI in agreement.

## Done

Hebrew mobile behavior, one entry payload under a loader, the server rejects a schedule the client must block, and job counts follow the mean and then the weight.
