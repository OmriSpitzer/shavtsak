# Agents

שבצ״ק is a Hebrew, right-to-left scheduler for one unit. This file is what to do. System shape lives in `ARCHITECTURE.md`. When a change moves both, update both.

## Do not change comments

Leave every comment that already exists. Do not rewrite, delete, translate, or restyle it.

## What to do

- Read `ARCHITECTURE.md` before editing behavior.
- Change the smallest set of files that finishes the request.
- Keep UI text Hebrew and right to left. Keep code, paths, collections, and docs in English.
- Reach data only through the API.
- Keep the shared eligibility check, the server check, and the Hebrew UI in agreement.
- Record notable changes in `CHANGELOG.md`.
- Add a stack piece only when the user asks.
- Don't change routes, try to use those that are implemented. If neccesary, remain REST-full
