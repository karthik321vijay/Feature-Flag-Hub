# Feature-Flag-Hub

A feature toggle management service built with the **MERN stack** (MongoDB, Express.js, React, Node.js).

Developers create flags, configure them per environment (dev, staging, prod), and roll features out gradually by percentage or to specific users. Client apps ask the service one question, *"is this feature on for this user?"*, and get a yes or no. A kill switch turns a misbehaving feature off in seconds, with no redeploy.

## The problem

Shipping a feature to everyone at once is risky. Teams want to release to 10% of users first, enable a beta for internal testers only, and switch a buggy feature off instantly. Commercial tools such as LaunchDarkly do this, but they are heavy and paid. FeatureFlag Hub is a small, self-hosted version that is easy to read and extend.

## Features

- **Flag management:** create, edit, archive, restore and delete flags, with search and pagination.
- **JSON configuration transfer:** export flags or import a versioned JSON file; existing keys are skipped rather than overwritten.
- **Per-environment config:** each flag has separate settings for `dev`, `staging` and `prod`.
- **Percentage rollouts:** a deterministic hash decides who is in, so a user never flips between on and off, and raising the percentage only adds users.
- **Targeting rules:** "always on for" rules such as `email ends with @company.com`, with six operators (equals, not equals, contains, starts with, ends with, in a list) and custom user attributes.
- **Kill switch:** one click forces a flag off everywhere.
- **API keys:** each key is bound to one environment, shown once, stored only as a SHA-256 hash, and can be revoked.
- **Evaluation API:** single-flag and all-flags endpoints for client apps, rate limited per key.
- **Client usage snippets:** each flag page generates copy-ready cURL and JavaScript evaluation examples using the flag key.
- **Audit log:** every change stores who, when, and the before and after values.
- **Analytics:** evaluation counts per day and per flag, built with MongoDB aggregation pipelines.
- **Role-based access:** the first account is an `admin`; later accounts are read-only `viewer`s.
- **Playground:** check what a specific user would see and which bucket they fall in.
- **QuickBite demo page:** a pretend food-delivery app whose button appears or disappears as you change the flag.

## Technologies

| Layer | Tools |
|---|---|
| Database | MongoDB, Mongoose (indexes, aggregation pipelines) |
| Backend | Node.js, Express.js, JWT, bcryptjs, Zod, Helmet, CORS, express-rate-limit, Morgan |
| Frontend | React 18, React Router 6, Vite |
| Testing | Jest, Supertest, mongodb-memory-server |

## Architecture

```
 Client app (any language)                 Dashboard (React + Vite)
        |  x-api-key                              |  Bearer JWT
        v                                         v
 +---------------------------------------------------------------+
 |                    Express API  (/api)                        |
 |  rateLimit -> apiKeyAuth / authenticate -> validate (Zod)     |
 |                        -> controller -> error handler         |
 +----------------+----------------------+-----------------------+
                  |                      |
        evaluationEngine (pure)     flagService + TTL cache
        hash.js (sha256 bucket)            |
                                           v
                                      MongoDB
                  Users | Flags | ApiKeys | AuditLogs | EvaluationStats
```

```
feature-flag-hub/
├── server/
│   ├── src/
│   │   ├── config/        env + database connection
│   │   ├── models/        User, Flag, ApiKey, AuditLog, EvaluationStat
│   │   ├── services/      hash, evaluationEngine (pure logic), cache, flagService, auditService
│   │   ├── middleware/    auth, apiKeyAuth, validate, rateLimit, errorHandler
│   │   ├── validators/    Zod schemas
│   │   ├── controllers/   one file per resource
│   │   ├── routes/        route table with middleware order
│   │   ├── scripts/       seed.js
│   │   ├── app.js         Express app (exported for tests)
│   │   └── server.js      boots DB + HTTP server
│   └── tests/             hash, engine (unit) and api (integration) tests
├── client/
│   └── src/
│       ├── pages/         Flags, FlagDetail, Playground, Demo, ApiKeys, Audit, Login
│       ├── components/    Layout, BucketStrip, Feedback
│       ├── api.js         fetch wrapper with uniform error handling
│       └── auth.jsx       auth context
├── docs/                  code walkthrough + screenshots
└── docker-compose.yml     optional local MongoDB
```

### How an evaluation works

`POST /api/evaluate` runs `evaluate(flag, environment, user)` in `server/src/services/evaluationEngine.js`:

1. Archived or killed flag: **off**.
2. Environment switched off: **off**.
3. A targeting rule matches the user: **on**.
4. Otherwise compute `bucket = sha256(flagKey + ":" + userId) % 100` and return **on** if `bucket < rolloutPercentage`.

The engine does no database or network calls, which is why it is easy to unit test. The same user always gets the same bucket, so a rollout from 20% to 50% keeps everyone who already had the feature.

## Setup and installation

**Prerequisites:** Node.js 18 or newer, and MongoDB (local install, Docker, or a free MongoDB Atlas cluster).

```bash
# 1. Install dependencies for both apps
npm run install:all

# 2. Start MongoDB (skip if you already have it running)
docker compose up -d

# 3. Configure the server
cp server/.env.example server/.env
#    edit server/.env: set MONGO_URI and a long random JWT_SECRET
```

## Running the application

Use two terminals.

```bash
# Terminal 1: API on http://localhost:5000
npm run seed      # once: creates an admin, 3 sample flags and a dev API key
npm run server

# Terminal 2: dashboard on http://localhost:5173
npm run client
```

Open http://localhost:5173 and sign in with the seeded admin (`admin@example.com` / `Admin@12345`, set in `server/.env`), or register a new account. The first account in an empty database becomes the admin.

**Try it in 2 minutes**

1. Open **QuickBite demo**. Priya sees the new button and Ravi does not (20% rollout in prod).
2. Open the `one-tap-reorder` flag, drag **prod** to 50%, and press **Save prod**.
3. Back on the demo page press **Refresh**. Ravi now sees the button, and Priya still has it.
4. On the flag page press **Kill switch**, then Refresh: everyone is back on the old flow.
5. Open **Audit log** and expand the entries to see the before and after values.

**Calling the API from a client app**

```bash
# create a key in the dashboard (API keys page), then:
curl -X POST http://localhost:5000/api/evaluate \
  -H "x-api-key: ffh_prod_xxxxxxxx" \
  -H "Content-Type: application/json" \
  -d '{"flag":"one-tap-reorder","user":{"id":"user_1150","email":"ravi@gmail.com"}}'
# {"flag":"one-tap-reorder","environment":"prod","enabled":false,"reason":"ROLLOUT_OUT"}
```

## API reference

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | none | Create account (first user is admin) |
| POST | `/api/auth/login` | none | Sign in, returns JWT |
| GET | `/api/auth/me` | JWT | Current user |
| GET | `/api/flags` | JWT | List flags (`search`, `archived`, `page`, `limit`) |
| GET | `/api/flags/export` | JWT | Export all flags as versioned JSON |
| POST | `/api/flags/import` | admin | Import flags from versioned JSON (existing keys are skipped) |
| POST | `/api/flags` | admin | Create flag |
| GET | `/api/flags/:key` | JWT | Get one flag |
| PUT | `/api/flags/:key` | admin | Update name or description |
| PUT | `/api/flags/:key/environments/:env` | admin | Update enabled, rollout %, rules |
| POST | `/api/flags/:key/kill` | admin | Set kill switch `{ killed: boolean }` |
| POST | `/api/flags/:key/archive` | admin | Archive or restore `{ archived: boolean }` |
| DELETE | `/api/flags/:key` | admin | Delete flag |
| GET / POST | `/api/keys` | JWT / admin | List or create API keys |
| DELETE | `/api/keys/:id` | admin | Revoke key |
| GET | `/api/audit` | JWT | Audit entries (`entityKey`, `page`, `limit`) |
| GET | `/api/stats/summary` | JWT | Counts and 7-day evaluation stats |
| POST | `/api/evaluate` | API key | Evaluate one flag for a user |
| POST | `/api/evaluate/all` | API key | Evaluate all active flags for a user |
| POST | `/api/playground/evaluate` | JWT | Dashboard tester (returns bucket) |
| GET | `/api/health` | none | Health check |

Errors always use the same shape: `{ "error": { "message": "...", "details": [{ "field", "message" }] } }`.

## Testing

```bash
npm test                      # all server tests
npm run test:unit --prefix server   # pure logic only, needs no database
```

- **Unit tests (28):** hashing (range, determinism, even spread) and the evaluation engine (switches, rollout, rule operators, "raising the percentage never removes anyone", about 20% of 10,000 users at a 20% rollout).
- **Integration tests (23):** auth and roles, validation errors, duplicate keys, flag CRUD, pagination and search, API key lifecycle, kill switch and cache invalidation, audit entries, stats aggregation, archive and delete.

The integration tests start an in-memory MongoDB with `mongodb-memory-server` (it downloads a MongoDB binary on first run). To use an existing MongoDB instead, set `TEST_MONGO_URI=mongodb://127.0.0.1:27017` before running `npm test`.

## Known limitations

- The flag cache is in memory per process. Running several API instances would need Redis (or similar) for cache invalidation.
- Clients poll the evaluation API; there is no real-time push of flag changes.
- Authentication uses a single access token (8 hours) stored in `localStorage`; there are no refresh tokens or password reset.
- Only two roles (`admin`, `viewer`) and a single workspace; there is no multi-tenant or per-project separation.
- Targeting rules compare string attributes and are OR-ed together; there is no AND grouping or percentage per rule.
- Analytics are stored as daily counters (UTC), not per-request events.
- Evaluation counting is fire-and-forget, so a counter write can be lost if the server crashes at that moment.

## Screenshots

Screenshots live in `docs/screenshots/` (see the list in that folder).

<!-- TODO before submitting: take the screenshots (or record a short screen capture) and uncomment/add:
![Flags](docs/screenshots/flags-list.png)
![Flag detail](docs/screenshots/flag-detail.png)
![Playground](docs/screenshots/playground.png)
![QuickBite demo](docs/screenshots/quickbite-demo.png)
![Audit log](docs/screenshots/audit-log.png)
-->

## AI development experience: Code0

<!--
TODO: FILL THIS SECTION IN YOURSELF, HONESTLY.
The assessment asks you to document 3-5 real activities where you used the Code0 VS Code extension.
Replace every placeholder below with what you actually did, including what Code0 got wrong
and what you changed. Delete this comment when done.
-->

**How I used Code0:** _Write 2-3 sentences: where in the workflow you used it (understanding code, generating, debugging, refactoring, testing) and how you judged its output._

| # | Task | What I asked Code0 | How it helped | What I verified myself | Final outcome |
|---|---|---|---|---|---|
| 1 | _e.g. Unit tests for `evaluationEngine.js`_ | _prompt summary_ | _what it produced_ | _edge cases I added, ran the tests_ | _result_ |
| 2 | _e.g. Zod validation for rule payloads_ | | | | |
| 3 | _e.g. Debugging a bug you hit_ | | | | |
| 4 | _optional_ | | | | |
| 5 | _optional_ | | | | |

Ideas for genuine Code0 tasks in this codebase: writing more engine edge-case tests, reviewing the Zod schemas for gaps, explaining the aggregation pipeline in `statsController.js`, refactoring a React page into smaller components, and tracking down a bug you introduce while extending a feature.

## Further reading

`docs/EXPLAINING_THE_CODE.md` walks through every part of the code and lists questions you may be asked about it.

## License

MIT
