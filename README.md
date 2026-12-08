# LineLens – OEE and downtime analytics for small factories

**Vertical:** Industries (workflow optimisation, business analytics, decision support)
**Live app:** https://YOUR-APP.onrender.com (replace after deploying)

## Problem
Small manufacturers cannot see how much paid machine time becomes good product. Records sit in notebooks and spreadsheets, and the standard measure, **OEE (Overall Equipment Effectiveness)**, usually needs software built for large plants. Owners guess which fix to fund first.
The product is designed around the decision this creates: identify which losses (stops, slow running, or rejects) are wasting planned production time, then prioritize a practical improvement.

## Solution
LineLens turns plain shift records into answers to two questions: **where do our hours go?** and **which fix pays most?**
- **Overview:** OEE with Availability, Performance and Quality against world-class targets, plus a loss waterfall from planned time to productive time.
- **Stop Pareto, machine ranking and auto-written insights** point to the biggest loss and the machine behind it.
- **What-if simulator:** cut stops, slow running or rejects and see projected OEE, extra good units and extra profit (₹) per 30 days.
- **Data:** add shifts, import/export CSV, load demo data.

## Architecture
```
public/ (HTML, CSS, JS)    --fetch /api-->  backend/server.js (Node + Express)  -->  one JSON file per workspace
 charts, simulator, forms                   validation, rate limit, headers,        (DATA_DIR)
                                            OEE summary endpoint
```
- One deployable unit: Express serves the frontend and the API from the same origin.
- Each browser gets a random private workspace id (`X-Workspace` header), so visitors never see each other's data and no login is needed.
- If the API is unreachable, the app keeps working from browser storage. If the server disk is reset, the browser re-uploads its cached data on the next visit.
- `backend/oee.js` holds the validation and OEE maths; it is copied from `public/app.js`, so server and browser always agree.

## API
All `/api/shifts` and `/api/summary` calls need the header `X-Workspace: <32 hex characters>`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | liveness check |
| GET | `/api/shifts` | list this workspace's shifts |
| POST | `/api/shifts` | add one shift (400 with a message if invalid) |
| POST | `/api/shifts/bulk` | add up to 5,000 shifts; returns added and rejected counts |
| DELETE | `/api/shifts/:id` | delete one shift |
| DELETE | `/api/shifts` | delete all shifts |
| GET | `/api/summary?machine=` | OEE, A/P/Q, minute breakdown, top stop reasons |

Shift body: `{"date":"2026-01-05","machine":"CNC-2","shift":"A","planned":480,"units":310,"rej":3,"cycle":90,"stops":"Changeover:55; Tool change:12"}`

## OEE maths
Run time = planned − stops. Ideal time = units × ideal seconds ÷ 60 (capped at run time).
Availability = run ÷ planned. Performance = ideal ÷ run. Quality = good ideal time ÷ ideal time.
**OEE = Availability × Performance × Quality = productive time ÷ planned time.**

CSV header: `date,machine,shift,planned_min,units,rejects,ideal_cycle_sec,stops` (stops as `reason:minutes` pairs separated by `;`).

## Security and quality
- Strict Content-Security-Policy (no inline scripts), `nosniff`, frame denial, no referrer.
- Input validation on server and browser; request size cap; row cap; per-IP rate limit; workspace ids are validated hex.
- All rendered text is HTML-escaped; CSV export neutralises formula injection.
- Keyboard users can skip to the main content and navigate the section tabs with arrow keys, Home, and End. The data table has scoped column headers, and updates are announced through a live status message.
- Automated tests: `npm test` (OEE maths, date and input validation, accessible page landmarks, CRUD, summary, workspace isolation). Browser self-tests: open `/#test` and read the console.

## Run locally
```
npm install
npm start      # http://localhost:3000
npm test
```

## Deploy (Render, free)
1. Push this repo to GitHub (public, one branch).
2. On render.com choose New → Blueprint (or Web Service), pick the repo. `render.yaml` sets build `npm install` and start `npm start`.
3. Open the generated `onrender.com` URL and paste it into the **Live app** line above.

Free hosts sleep when idle (first load can be slow) and may reset local files on restart; set `DATA_DIR` to a persistent disk for durable storage.

## Deploy (Vercel)
Import the project and deploy it with the Express framework preset. If the repository contains this project inside a `linelens` subfolder, set Vercel's Root Directory to `linelens`; otherwise use the repository root. Vercel serves files from `public/` and runs the Express app exported by `app.js`. Its temporary filesystem is not durable, so use browser storage or a persistent external database for data that must survive cold starts.

## Assumptions
Ideal cycle time is known; stops are logged per shift with a reason; world-class targets are OEE 85%, Availability 90%, Performance 95%, Quality 99%; profit per good unit is entered by the user.

## Future work
Postgres storage, user accounts, sensor/IoT feeds, shift trend charts, alerts for repeat stops.
