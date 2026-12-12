# Shavtsak

שבצ״ק is a Hebrew, right-to-left scheduler for one unit. It keeps people, missions, and the fairness table in one place, then fills open seats for the next few days.

There is no login. Everyone who opens the app can manage the unit. The people who get scheduled are the people created in ניהול משתמשים.

## Screens

| Screen | What it is |
| --- | --- |
| ניהול צדק | Fairness table. One row per person, one column per job, each cell a count of assignments |
| ניהול שיבוצים | Schedule. A timeline of today and tomorrow, with arrows to move the window |
| ניהול משימות | Missions the schedule is filled from: dates, hours, headcount, rank, qualifications |
| ניהול משתמשים | People, ranks, qualifications, and home / miluim status. Excel import and export live here |

The app opens on ניהול צדק. A loader covers the first load. If that load fails, the screen stays on a Hebrew retry.

## How a run fills seats

A run looks at each person’s status for today, tomorrow, and the day after. It opens seats only on those days.

A person takes a seat when all of these hold:

- They are in miluim for the whole shift (home, miluim, going, or returning)
- Their rank sits inside the mission’s range
- They hold every qualification the mission requires
- The shift does not overlap another assignment, and rest holds when the mission asks for it

Finished assignments stay and already count. Among people who can take the seat, the one furthest below that job’s average count gets it. Equal gaps go to the person whose rest is closest to eight hours, then to the higher weight, then to Hebrew name order. A seat nobody can take stays empty.

The rules are written out in [`api/scheduler/DESIGN.md`](api/scheduler/DESIGN.md).

## Stack

| Piece | Role |
| --- | --- |
| React, Vite, TypeScript, Tailwind | Hebrew UI |
| Node.js, Express, TypeScript | HTTP API and the scheduler |
| MongoDB | People, missions, jobs, assignments |
| `shared/` | Types and Excel helpers used by the app and the API |

The browser talks only to the API. The API is the only process that uses MongoDB.

```
Browser
  └── /api
        └── Node.js
              └── MongoDB
```

## Layout

```
app/        React client
api/        Express server, MongoDB models, scheduler
shared/     Types and Excel helpers
docs/       Architecture and agent notes
```

## Run locally

Node 22. Two terminals.

**API** — from `api/`:

```bash
npm install
```

Create `api/.env` with a MongoDB connection string:

```
MONGODB_URI=mongodb://localhost:27017/shavtsak
```

```bash
npm run dev
```

The API listens on port `3000`.

**App** — from `app/`:

```bash
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:3000`. Open the URL Vite prints (usually `http://localhost:5173`).

**One process.** Build the client, then start the API with `NODE_ENV=production`. It serves `app/dist` and the API on the same port:

```bash
npm install --prefix api
npm install --prefix app
npm run build --prefix app
```

```bash
# from api/, with MONGODB_URI set
set NODE_ENV=production
npm start
```

On macOS or Linux, use `NODE_ENV=production npm start` instead of `set`.

## Further reading

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — data, screens, and how the client loads
- [`api/scheduler/DESIGN.md`](api/scheduler/DESIGN.md) — eligibility, fairness, and the fill algorithm
