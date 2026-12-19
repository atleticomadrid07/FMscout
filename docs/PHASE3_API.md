# PHASE3_API.md: backend API design

Status: **done (2026-11-22), D-020.** All five slices built and verified on EPL 2025/26. Drafted 2026-11-21; the six decisions in §5 were taken as recommended, and slice 3d's details were the user's calls (§9). What changed while building is in §8. The live reference is the generated OpenAPI document (`/docs` when the server runs; committed as `backend/tests/unit/api/openapi.json`).

## 1. Goal and exit criterion

A read-only HTTP API over `scouting.db` that serves everything the MVP UI (Phase 4) needs: search, player card, full stat table, radar data (templates), group views for bars/scatter/rankings, and comparisons. **Exit criterion (PLAN):** API contract tests pass. **Met** (633 tests on the user's machine expected after 3e).

**Not in Phase 3:** writes of any kind, auth, team pages (Phase 5), FM data (Phase 6), shot maps/heatmaps (Phase 8), custom-template storage (see decision 5).

## 2. Rules it inherits

- **Never calls PitchAPI** and never loads the API key. Only the sync CLI does (D-004).
- **Layering:** `api → metrics, db, domain, config`; never `adapters`, `ingest` or `cli` (ARCHITECTURE.md).
- **Read-only database connection** (`sqlite:///file:/abs/path?mode=ro&uri=true`): the API physically can't write `scouting.db`. Schema version checked at startup (`check_schema_current`); an out-of-date schema answers 503.
- **Provenance in every response** (project rules §7): source, competition, season, minutes, sample size, peer group and size, model-output flag, and the reason when a percentile is missing. Null stays null in JSON (never 0).
- **Local only:** binds to 127.0.0.1; CORS allows the Vite dev server (`localhost:5173`) only.

## 3. Shape of the code (as built)

```
src/scouting/api/
  app.py        create_app(): routers, CORS, error handlers, startup schema check, OpenAPI clean-up
  deps.py       read-only engine + per-request Session; scope/player resolution; search index cache
  errors.py     ApiError, the {"error": {code, message}} envelope, ERROR_RESPONSES / SCOPED_ERROR_RESPONSES,
                install_openapi (no 422s: validation errors are 400 BAD_REQUEST)
  schemas.py    Pydantic response models = the contract
  mapping.py    shared response helpers: provenance, group_out, rate_scale, stat lines, metric codes,
                roles, templates, MAX_METRICS (14)
  ranking.py    other thresholds and outsiders: custom_threshold, season_at, rank_in
  search.py     the player name index (decision 1)
  routes/       meta.py, scopes.py, metrics.py, templates.py, players.py, groups.py, compare.py
```

Supporting code outside `api/`: `db/queries.py` (scope summaries, search entries, player extras, per-match values, `group_view`), `metrics/percentiles.py` (`eligible_value`, `MIN_MINUTES_FLOOR`, `LiveGroup`, `live_group`), `metrics/templates.py` (`apply_template`, `missing_reason`, `stat_reason`). `scouting serve` runs uvicorn with the app factory by import string.

**Dependencies (the user ran `uv add`):** `fastapi`, `uvicorn`, `rapidfuzz`.

## 4. Endpoints (all `GET`, prefix `/api/v1`)

| Endpoint | Serves | Slice |
|---|---|---|
| `/health` | liveness + schema version | 3a |
| `/scopes`, `/scopes/{key}` | seasons available, coverage, default min minutes, peer groups, `computed_at` | 3a |
| `/metrics`, `/metrics/{code}` | the registry: label, unit, kind, basis, model flag, direction, outcome, `volume_of`, applies_to, min attempts, description | 3a |
| `/templates`, `/templates/{id}` | built-in templates (sections, metric codes) | 3a |
| `/templates/check?role=&metrics=` | findings for a custom metric list: `severity`, `rule`, `message`, `metric` | 4c-2 |
| `/players/search?q=&team=&role=&min_minutes=&limit=` | ranked name matches with score and `exact` | 3b |
| `/players/{id}` | player card: profile, teams, starts by role, peer role, 6/8 block, rating, group, why not ranked, coverage | 3b |
| `/players/{id}/stats?metrics=&min_minutes=` | stat table; `missing` for asked-for metrics he has no line for | 3b, 3d |
| `/players/{id}/matches?metric=` | one metric per appearance (null = no data) | 3b |
| `/players/{id}/template?template=&min_minutes=` | radar data, sections → rows (same lines as `/stats`) | 3c, 3d |
| `/groups/{role}?metrics=&sort=&min_minutes=` | every group member on chosen metrics, sorted best first | 3c, 3d |
| `/compare?players=&metrics=\|template=&against=&min_minutes=` | 2–6 players side by side, own groups or all against one, `outside_group` | 3d |

Every data endpoint takes `scope=` (e.g. `l_4WFCIZ.2025-2026`). Error codes: `SCOPE_NOT_FOUND` 404, `SCOPE_NOT_AGGREGATED` 409, `PLAYER_NOT_FOUND` 404, `PLAYER_NOT_IN_SCOPE` 404, `UNKNOWN_METRIC` 404, `UNKNOWN_TEMPLATE` 404, `GROUP_NOT_FOUND` 404, `UNKNOWN_ROLE` 400, `TEMPLATE_REQUIRED` 400, `BAD_REQUEST` 400, `NOT_FOUND` 404 / `METHOD_NOT_ALLOWED` 405 (unknown routes), `SCHEMA_OUT_OF_DATE` 503. Clients branch on `code`, never on `message`.

## 5. Decisions (approved 2026-11-22: all recommended; recorded in D-020)

1. **Player search: in-memory index with rapidfuzz** (rejected: SQLite FTS5).
2. **IDs in URLs: source IDs** (`p_1reWwN`; scope key `l_4WFCIZ.2025-2026`) (rejected: internal integer IDs).
3. **Sync handlers** (rejected: async with aiosqlite).
4. **Non-default minimum minutes in Phase 3** (slice 3d), computed on the fly, `stored: false`.
5. **Custom templates not in Phase 3**; decide in Phase 4.
6. **Contract tests: endpoint tests + OpenAPI snapshot** (`UPDATE_OPENAPI=1 uv run pytest tests/unit/api/test_api_meta.py -k openapi` after a deliberate change).
7. **Compare as `GET`**, 2–6 players.

## 6. What the responses show (checked by the tests)

- Every stat: `minutes`, `matches`, `basis`; every percentile: `ranked_among` and the group (`role`, `size`, `min_minutes`, `small_sample` below 20, `stored`).
- `reason` whenever `pct` is null ("needs 100 attempts (has 18)", "not ranked: below 855 min", "no peer role", "no data", "5 min with data (needs 90)", "nobody in the W group ranks on it", "no GK players with at least M min").
- `model: true` on model outputs; `direction` for the UI to flip lower-is-better; `outcome` and `volume_of` on metric definitions; `rate_scale` on fractions.
- Coverage on scopes and players (matches without advanced analytics, heatmaps missing).
- The 6/8 block on central mids (method, depth in metres, borderline); the depth display stays optional in the UI (D-018).
- Cross-group views flagged: `same_group: false` (template for another position), `outside_group: true` (compare).

## 7. Slices

| Slice | Builds | Verified on EPL 2025/26 |
|---|---|---|
| 3a | Skeleton, read-only engine, envelope, `/health`, `/scopes`, `/metrics`, `/templates`, `scouting serve`, snapshot test | health ok, full coverage, W template, error envelope |
| 3b | Search, card, stats, per-match values | the five test names resolve first; Salah's card and stats |
| 3c | `/players/{id}/template`, `/groups/{role}` | Salah's W radar = the CLI on all 12 metrics; W top 10 = `report peers` |
| 3d | `/compare`, on-the-fly `min_minutes` | Haaland against wingers flagged outside; W group 72 at 600 min |
| 3e | OpenAPI without unused 422s, README "Using the API", docs | (test run to confirm: 633) |

## 8. As built: details settled while building

- **Schema check doesn't stop the server:** a problem is kept in `app.state.schema_problem`; data endpoints answer 503 `SCHEMA_OUT_OF_DATE`, `/health` stays 200 and reports it. Restart after a migration; nothing to restart after `aggregate`.
- **Search scoring:** exact name or short name 100 (`exact: true`), surname 97, initial + surname 95, otherwise WRatio capped at 94; below 75 dropped; ties → more minutes, then name. Fuzzy noise for short names is backlog.
- **`rate_scale`:** `share` (0–1) for success rates; `percent` (0–100) or `metres` for averaged keeper rates, whose `total` and per-match `value` are `null` (stored as rate × weight).
- **`missing`** in `/stats`: asked-for codes the player has no line for.
- **`/matches`:** every appearance, oldest first, opponent, venue, the score from his team's side; `attempts`/`rate` for fractions.
- **409 `SCOPE_NOT_AGGREGATED`** listed only on routes that need season stats. **No 422s** in the OpenAPI document (3e): validation errors are 400 `BAD_REQUEST`.
- **Template rows are `/stats` lines** (identical fields and numbers); a metric without data → minutes 0, nulls, "no data". `template=` takes an id or a role.
- **`/groups`:** members only (players under the threshold aren't in a group); up to 14 metrics; best first respecting direction, no value last; the UI picks scatter labels.
- **Other thresholds:** `live_group` uses the stored eligibility rules and midpoint formula and reproduces every stored percentile at the stored threshold (tested). The stored threshold passed explicitly uses the stored numbers.
- **Outsiders** (compare): ranked against the members only; rates need the minimum attempts; per-90s need 90 minutes of exposure, capped at the group's own threshold.
- **Search index cache:** per scope, keyed on `computed_at`.
- **Added in Phase 4 (slice 4c-3):** `against=ROLE` on `/players/{id}/stats` and `/template` ranks him against that role's members without adding him, with `/compare`'s rules and numbers (a test compares them). Both responses have `outside_group`. His own role with enough minutes gives the normal response. If nobody reaches the threshold, the group has size 0 and each reason says so (`/compare` returns a null group there).
- **Added in Phase 4 (slice 4c-2):** `/templates/check` runs `check_template` on a metric list as a custom template. Unknown, duplicate and wrong-position metrics are findings with severity `error` in a 200, not HTTP errors (a checker should report every problem at once); an unknown role is 400 `UNKNOWN_ROLE`. No season coverage check. Finding messages use metric labels, in `report templates` too.
- **Added in Phase 4 (slice 4b):** `/metrics` returns `category` (8 display groups) and `display_order` from the registry's `CATEGORIES`.

## 9. Slice 3c/3d choices (final)

- **3c (approved as proposed):** default template = his own peer role's; another position's template stays ranked in his own group (`same_group: false`); `/groups` members only, sorted by the first metric, the UI labels scatters. Changed while building: up to 14 metrics (the largest template), not 12.
- **3d (user, 2026-11-22):** A, compare's default metrics = **the first listed player's template** ("the user can always change to the second player's … once UI is implemented"); B, outsiders ranked **against the members only** ("I don't want statistics being skewed if … a FM player is added with bananas stats"); C, `min_minutes` on all four endpoints; D, **90 minutes** minimum.
