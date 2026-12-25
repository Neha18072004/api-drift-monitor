# API Drift Monitor

Saves the normal response structure of an API, re-checks it on a schedule, and reports every structural change as **BREAKING** or **SAFE**.

## The problem

APIs sometimes rename a field, remove it or change its type without warning. The API still returns HTTP 200, so uptime checks stay green while the apps that depend on it break.

API Drift Monitor compares the *structure* of each response with a saved baseline, so you see the change before your users report it.

## Features

- Saves a baseline structure from the first successful check
- Checks each API on its own schedule, or on demand
- Reports removed fields, added fields, type changes and optional/required changes, with exact paths such as `items[].price`
- Accepts an intentional change as the new baseline
- Keeps API failures (timeouts, non-2xx responses, invalid JSON) separate from drift
- Shows check history, the current changes and the baseline structure
- Searches and filters monitors by status
- Blocks URLs that point to private or local addresses
- Stores structures only, never response values

## Technologies

| Part | Used | Why |
|---|---|---|
| Backend | Node.js, Express 5 | Express 5 passes errors from async handlers to the error middleware |
| Database | MongoDB, Mongoose | The baseline is a recursive structure, which fits a document |
| Frontend | React, Vite, React Router, plain CSS | Three pages, with filters kept in the page URL |
| Tests | node:test, supertest, mongodb-memory-server | Real HTTP requests and a real temporary database, without mocks |

HTTP requests use Node's built-in `fetch`, and `.env` is loaded with Node's `--env-file`.

## Architecture

```mermaid
flowchart LR
    Browser["React app"] -->|"/api"| Routes["Express routes and controllers"]
    Routes --> Check["Check service"]
    Scheduler["Scheduler, every 30 s"] --> Check
    Check --> Fetch["fetchSchema: URL safety, fetch, inferSchema"]
    Fetch -->|GET| Api["Monitored API"]
    Check --> Compare["compareSchemas"]
    Check --> DB[("MongoDB")]
    Routes --> DB
    Scheduler --> DB
```

`inferSchema` and `compareSchemas` are pure functions with no database or network access.

## Folder structure

```
server/
  src/
    config/        environment settings, database connection
    models/        Monitor, Check and the change format they share
    routes/        URL paths
    controllers/   request handling
    services/      schema logic, URL safety, checks, scheduler, validation
    middleware/    error handling, ID validation
    app.js         Express app, imported by the tests
    server.js      connects to MongoDB, starts the app and scheduler
  tests/
client/
  src/
    api/           requests and the data-loading hook
    components/
    pages/         dashboard, add monitor, monitor details
demo-api/          small API that can change its own structure
```

## Setup

You need:

- Node.js 20.19 or later in version 20, or 22.12 or later
- MongoDB running locally, or a connection string for another MongoDB server

Install each part from the project root:

```bash
(cd server && npm install && cp .env.example .env)
(cd client && npm install)
(cd demo-api && npm install)
```

### Environment variables

Set these in `server/.env`:

| Variable | Default | Purpose |
|---|---|---|
| `MONGODB_URI` | none, required | MongoDB connection string |
| `PORT` | `4000` | Port for the server. If you change it, also change the proxy in `client/vite.config.js`. |
| `ALLOW_LOCAL_URLS` | `false` | `true` allows monitoring local and private addresses. Use it only for the demo. |

## Run

Use one terminal for each:

```bash
cd server && npm run dev
```

```bash
cd client && npm run dev
```

Then open http://localhost:5174.

## REST API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/monitors` | Create a monitor from `name`, `url` and optional `intervalMinutes` |
| GET | `/api/monitors` | List monitors. Optional `search` and `status`. |
| GET | `/api/monitors/:id` | Get one monitor with its baseline and current changes |
| PATCH | `/api/monitors/:id` | Update `name`, `intervalMinutes` or `isActive` |
| DELETE | `/api/monitors/:id` | Delete a monitor and its checks |
| POST | `/api/monitors/:id/check` | Check now |
| POST | `/api/monitors/:id/accept-baseline` | Fetch the API and save its structure as the new baseline |
| GET | `/api/monitors/:id/checks` | Check history, newest first. Optional `page` and `limit` (up to 100). |
| GET | `/api/stats` | Number of monitors in each status |
| GET | `/api/health` | Server and database status |

Errors always use this format:

```json
{ "error": { "message": "Validation failed", "details": { "name": "Name is required" } } }
```

| Status | Meaning |
|---|---|
| 400 | Invalid input or ID |
| 404 | Monitor or route not found |
| 409 | A check is already running for this monitor |
| 502 | The baseline could not be accepted because the monitored API failed |
| 503 | Health check only: the database is not connected |

A manual check returns 200 even when the monitored API fails. The check itself worked, and its result is `error`.

## How drift detection works

1. **Fetch.** The server sends a GET request with a 10-second timeout and a 1 MB response limit.
2. **Infer.** `inferSchema` turns the JSON into a description of its types. Array items are merged into one structure, and a field missing from some items is marked optional.
3. **Compare.** `compareSchemas` compares that description with the baseline.
4. **Save.** The result is added to the history and becomes the monitor's status.

For example, `{ "id": 1, "tags": ["new"] }` is stored as:

```json
{
  "types": ["object"],
  "properties": [
    { "name": "id", "optional": false, "schema": { "types": ["number"] } },
    {
      "name": "tags",
      "optional": false,
      "schema": { "types": ["array"], "items": { "types": ["string"] } }
    }
  ]
}
```

| Change | Severity |
|---|---|
| Field removed | BREAKING |
| Type changed, or a new possible type (including null) | BREAKING |
| Required field became optional | BREAKING |
| Field added | SAFE |
| Optional field became required | SAFE |
| A possible type no longer appears | SAFE |

A rename appears as one removed field and one added field. Different values with the same structure are not drift.

If a check fails, the monitor's status becomes `error`. Its baseline and known changes stay as they were.

## Tests

```bash
(cd server && npm test)
(cd client && npm test)
```

The server tests don't need a running MongoDB. The first run downloads a MongoDB binary for the temporary test database, so it takes longer. The client tests cover `format.js`; they mock `Date.now()` so they never depend on the clock.

## Demo

1. Set `ALLOW_LOCAL_URLS=true` in `server/.env`, then start the server and client.
2. In a third terminal, start the demo API: `cd demo-api && npm start`
3. In the app, add a monitor with the URL `http://localhost:4100/products`.
4. Click **Check now**. The first check saves the baseline, and the status is Healthy.
5. Switch the demo API to each mode below, and click **Check now** after each one.

   | Command | Result |
   |---|---|
   | `curl -X POST localhost:4100/mode/safe` | Safe drift: `rating` was added |
   | `curl -X POST localhost:4100/mode/breaking` | Breaking drift: `price` was removed, `id` changed from number to string, `cost` was added |
   | `curl -X POST localhost:4100/mode/error` | Check failed, and the baseline is unchanged |

6. Switch back to `breaking`, then click **Accept as baseline** and confirm. The status returns to Healthy.
7. To start again, use `curl -X POST localhost:4100/mode/original`.

## Screenshots

All screenshots use the demo API.

### Dashboard

![Dashboard with status counts, search and four monitors: one with breaking drift, one with safe drift, one failed and one healthy](docs/screenshots/dashboard.png)

### Monitor details

![Monitor details with breaking and safe changes, check history and the baseline structure](docs/screenshots/monitor-details.png)

### Add monitor

![Add monitor form with an inline error under the API URL field](docs/screenshots/add-monitor.png)

## Known limitations

**Security**

- **DNS rebinding:** the server checks the address a hostname resolves to, then `fetch` resolves it again. An attacker who controls the DNS could return a public address first and a private one second. Fixing this means connecting to the exact address that was checked.
- **No login:** anyone who can reach the server can use it, so don't expose it to the internet as it is.
- **Secrets in URLs:** a key in a query string is stored and shown as plain text.

**Drift detection**

- **One response is one sample:** if an API sometimes leaves out a field, a check can report drift even though nothing changed on purpose.
- **Null in the baseline:** a field that was `null` when the baseline was saved is reported as BREAKING once it has a value.
- **Empty arrays in the baseline:** their items are unknown, so changes inside them aren't reported until a new baseline is accepted.
- **Objects used as dictionaries:** if keys are IDs or dates, each new key counts as an added field.
- **Only public GET endpoints that return JSON:** custom headers and authentication are not supported.

**Operation**

- **One server process:** the lock that prevents overlapping checks is in memory, so two processes could check the same monitor at once.
- **History is kept for 30 days:** a monitor on the default 5-minute interval adds about 288 checks a day; MongoDB deletes older ones automatically.
- **Limits:** JSON nested more than 30 levels is recorded as an error, and only the first 1,000 changes of a check are stored, breaking ones first.
- **DNS lookup time:** the 10-second timeout covers the request and response, but not the address check before it.

## AI development experience: Code0

The initial version of this project was built with Claude Code. I then used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) for the three tasks below, and Claude Code to help review its output.

### 1. Understanding the check flow

- **Task:** Trace one feature through the whole stack.
- **What I asked:** Trace what happens when a user clicks "Check now", from the React button to the database and back, naming each file and function in order.
- **How it helped:** Code0 mapped the full path: the details page, the request helper, the Express route and controller, the check service, the API fetch, the schema comparison and the two database writes. It gave line numbers for the main steps.
- **What was verified:** The files, functions and line numbers were compared with the source in a Claude Code review, and they matched. The review found one mistake: Code0 said `getResult` can return `error`, but `evaluate` returns that earlier, when nothing could be fetched.
- **Outcome:** A correct map of the main workflow, with one correction. No code changed.

### 2. Deleting old check history

- **Task:** Check history grew forever, by about 288 checks a day for each monitor on the default interval.
- **What I asked:** Delete checks older than 30 days with a MongoDB TTL index on `checkedAt`, keep the existing index, and add a test.
- **How it helped:** Code0 added the index in `server/src/models/Check.js`, wrote tests for the expiry and the existing index, and updated this README.
- **What was verified:** The diff was reviewed with Claude Code and the full server suite was run. The review found that an older test used dates more than 30 days in the past, so the new index could have deleted its data while it ran. That test now uses recent dates.
- **Outcome:** MongoDB removes old checks automatically. All 130 server tests pass.

### 3. Testing and fixing relative times

- **Task:** The frontend had no automated tests.
- **What I asked:** Add tests for `client/src/format.js` around each change of unit, with a mocked clock, and tell me about any bug before changing the code.
- **How it helped:** Two of the eight tests failed and exposed a real rounding bug. A check from 59 minutes and 59 seconds ago was shown as "60 minutes ago", and one from just under a day ago as "24 hours ago". Code0 explained the cause and offered to fix the code or change the tests.
- **What was verified:** I chose to fix the code, so the tests kept the correct behaviour. The cause is `Math.round(-59.98)` giving -60, while `Math.ceil` gives -59. I looked through the diff, and both test suites were run again after the fix.
- **Outcome:** Times now round down correctly. All 8 client tests pass.
