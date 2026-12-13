# App

<p>
  <img alt="React" src="https://img.shields.io/badge/React-19-149ECA?style=flat&logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white">
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white">
  <img alt="React Router" src="https://img.shields.io/badge/React_Router-CA4245?style=flat&logo=reactrouter&logoColor=white">
</p>

Hebrew client for one unit. It opens on ניהול צדק. There is no login. The browser talks only to the API.

## Screens

| Screen | Route |
| --- | --- |
| ניהול צדק | `/` |
| ניהול שיבוצים | `/assignments` |
| ניהול משימות | `/jobs` |
| ניהול משתמשים | `/users` |

A loader covers the first load. If that load fails, the screen stays on a Hebrew retry.

## Run

From this folder, with the API already on port `3000`:

```bash
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:3000`. Open the URL it prints.

| Script | What it does |
| --- | --- |
| `dev` | Vite dev server |
| `build` | Typecheck, then write `dist/` |
| `preview` | Serve the production bundle |
| `lint` | ESLint |

## Layout

```
src/components   screens, navbar, cards
src/contexts     load, error, and ui state
src/pages        loader and retry
services         requests to /api
```

Types and Excel helpers live in [`../shared`](../shared). Product overview is in the [root README](../README.md).
