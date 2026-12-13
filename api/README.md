# API

<p>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-22-339933?style=flat&logo=nodedotjs&logoColor=white">
  <img alt="Express" src="https://img.shields.io/badge/Express-5-000000?style=flat&logo=express&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white">
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB-47A248?style=flat&logo=mongodb&logoColor=white">
  <img alt="Mongoose" src="https://img.shields.io/badge/Mongoose-880000?style=flat&logo=mongoose&logoColor=white">
</p>

HTTP API and the scheduler. This is the only process that uses MongoDB. In production it also serves the built client.

## Run

From this folder:

```bash
npm install
```

Create `.env`:

```
MONGODB_URI=mongodb://localhost:27017/shavtsak
```

```bash
npm run dev
```

Listens on port `3000` (`PORT` overrides it). With `NODE_ENV=production`, the same process serves `../app/dist`.

## Routes

| Path | What it does |
| --- | --- |
| `/api/users` | People. Create, update, delete, status, Excel import |
| `/api/missions` | Missions the schedule is filled from |
| `/api/schedule` | Read the board, run a fill, or clear the next three days |
| `/api/schedule/fairness` | Fairness table |
| `/api/schedule/assignment/:id` | Add, change, or remove one seat |
| `/api/ranks` | Rank catalog |
| `/api/qualifications` | Qualification catalog |

A fill keeps finished assignments and opens seats on today, tomorrow, and the day after. The rules are in [`scheduler/DESIGN.md`](scheduler/DESIGN.md).

## Layout

```
server.js      Express entry
config.js      port, Mongo URI, production client path
routes/        users, missions, schedule, ranks, qualifications
db/            Mongoose models and seed JSON
scheduler/     eligibility, fairness, and the fill
```

`npm run init_test` clears a database named `test` and loads `db/seed`. It refuses any other database.

Product overview is in the [root README](../README.md).
