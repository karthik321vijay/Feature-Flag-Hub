# Explaining the code

The assessment says you must be able to explain every component. Read this, then open each file while you read its section. If something here does not match what you see in the code, trust the code.

## 1. The request path

Every API call goes through the same stages, wired in `server/src/routes/index.js`:

1. **Rate limit** (`middleware/rateLimit.js`): auth routes and evaluate routes have limits. Skipped when `NODE_ENV=test`.
2. **Authentication**: `authenticate` (JWT, for dashboard users) or `apiKeyAuth` (for client apps).
3. **Authorization**: `requireAdmin` on every write route.
4. **Validation** (`middleware/validate.js` + `validators/schemas.js`): Zod parses the body. Invalid input never reaches a controller.
5. **Controller**: business logic, wrapped in `asyncHandler` so async errors reach the error middleware.
6. **Error handler** (`middleware/errorHandler.js`): turns Zod errors, duplicate-key errors, bad ObjectIds and our own `ApiError`s into one JSON shape.

## 2. The evaluation engine (`services/evaluationEngine.js`)

The most important file. It is a pure function: `evaluate(flag, environment, user)` returns `{ enabled, reason, bucket? }`.

Order of checks: archived, killed, environment off, matching rule, then rollout. The order matters: the kill switch must beat everything, including a matching rule.

**Hashing** (`services/hash.js`): `sha256(flagKey + ":" + userId)`, take the first 4 bytes as an unsigned integer, `% 100`. Why not `Math.random()`? Because the user would flip between on and off on each request. Why include the flag key? So the same users are not always the first to get every feature. Why does raising 20% to 50% keep existing users? A user's bucket never changes; the rollout is just the cut-off `bucket < percentage`.

## 3. Data models (`server/src/models`)

- **Flag**: one document per flag. `environments.{dev,staging,prod}` are embedded subdocuments (enabled, rolloutPercentage, rules). Embedding is right here because environments are always read and written with their flag. `key` has a unique index.
- **ApiKey**: stores `keyHash` (SHA-256) and a short `prefix`, never the key itself. `keyHash` is `select: false` so it is not returned by default.
- **AuditLog**: append-only. No route updates or deletes entries.
- **EvaluationStat**: one document per flag + environment + day with a unique compound index; counters are incremented with `$inc` and `upsert`, so concurrent evaluations do not overwrite each other.
- **User**: password stored as a bcrypt hash, also `select: false`.

## 4. Caching (`services/cache.js`, `services/flagService.js`)

Evaluations are frequent, so flag documents are cached for 30 seconds. Every flag write calls `invalidate(key)`, so a kill switch takes effect immediately on that server. A "not found" result is cached too, which protects the database from repeated lookups of a typo. Limitation: the cache is per process.

## 5. Security decisions

- Passwords: bcrypt. Tokens: JWT signed with `JWT_SECRET`; the server refuses to start in production with the default secret.
- API keys: random 24 bytes, shown once, stored hashed, bound to one environment, revocable.
- `helmet` for headers, `express.json({ limit: '100kb' })` to bound payloads, regex search input is escaped to avoid regex injection.
- Roles are enforced on the server, not just hidden in the UI.

## 6. Frontend (`client/src`)

- `api.js`: one fetch wrapper. Adds the token, turns error responses into `ApiError`s with readable messages, and signs the user out on 401.
- `auth.jsx`: context holding the user; restores the session from the stored token on load.
- `FlagDetail.jsx`: each environment card keeps a **draft** in local state and only sends it on Save, so the dashboard never changes production by accident while you drag a slider. Dirty state is detected by comparing the draft with the saved config.
- `BucketStrip.jsx`: 100 cells for buckets 0 to 99; cells below the percentage are filled; a user's bucket is marked.
- `Demo.jsx`: evaluates six users through the playground endpoint and shows the button only when the selected user's result is enabled.

## 7. Questions you may be asked

**Why a pure evaluation function?** No I/O means fast, deterministic tests and no hidden dependencies.

**What happens if two admins edit the same flag?** Last write wins. A fix would be to add a `version` field and reject stale updates with 409 (optimistic concurrency).

**How would you scale this?** Move the cache to Redis with pub/sub invalidation, add a read replica for evaluation reads, and batch stat writes.

**Why embed environments instead of a separate collection?** They are always loaded together, there are exactly three, and a single document update is atomic.

**Why return 404 for an unknown flag instead of `false`?** A typo in a flag key would otherwise silently disable a feature. A 404 makes the mistake visible. Client SDKs should treat errors as their own default.

**What would you add next?** Optimistic concurrency, Redis cache, Server-Sent Events so clients get changes without polling, refresh tokens, per-project workspaces, and rule groups with AND logic.

**How do you know the rollout is fair?** `hash.test.js` checks that 20,000 users spread within about 15% of even across ten bands, and `engine.test.js` checks that about 20% of 10,000 users are enabled at a 20% rollout.
