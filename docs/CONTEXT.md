# CONTEXT.md: start here in a new session

A complete briefing for Claude picking up this project cold. Read this first, then the docs it points to as needed. Last updated: 2026-11-22, after Phase 3 was finished. **Phase 4 has moved on since (4a to 4c-3 done, 4d-1 and 4d-2 built): the newest session in MEMORY.md and PHASE4_UI.md are ahead of this file.** Since 2026-12-19 work happens in Claude Code in the repo; see the root `CLAUDE.md` §15.

**Docs (all in the repo's `docs/` folder, canonical since 2026-12-19):** DECISIONS.md (every decision, D-001 to D-023, with reasons) · SCHEMA.md (data model and rules) · PLAN.md (phases, slices, status, open questions) · PHASE3_API.md (the API as built: endpoints, code shape, details) · PHASE4_UI.md (the UI design and slices) · PITCHAPI_NOTES.md (verified API facts) · ERRORS.md (mistakes not to repeat) · MEMORY.md (session log) · TEMPLATE_OPTIONS.md (the option lists the template picks came from; the TOML file is authoritative) · ARCHITECTURE.md (layer and dependency rules; follow them). The repo's own README (rewritten at the Phase 2 close-out, "Using the API" section added at 3e) is the setup reference.

---

## 1. The project in one paragraph

A dual scouting tool for Daryl Lee (computer engineering student). **Real-world mode:** search players, show season stats, radars/bars/scatter, compare players on chosen metrics, all from PitchAPI data (free, match-level only, no search or season-total endpoints, so we crawl matches and aggregate ourselves). **FM mode (later):** import FM24 `.rtf` player-view exports and compare FM vs FM or FM vs real through an explicit comparability layer. Stack: Python 3.12 backend (uv, SQLAlchemy 2.1 + Alembic, SQLite, Typer CLI, Pydantic v2, FastAPI + uvicorn, rapidfuzz, pytest, ruff, mypy --strict); React frontend since Phase 4 (see PHASE4_UI.md). Local-only for now (D-007; the user has since confirmed PitchAPI's terms allow caching and hosting, see MEMORY.md 2026-11-29).

## 2. Where we are (as of 2026-11-22)

| Phase | Status |
|---|---|
| 0 Spike + schema | Done |
| 1 Ingestion (EPL 2025/26) | Done: 380 matches, 537 players, 849,359 stat values, 19 formations mapped |
| 2 Aggregation, percentiles, 6/8 split, position templates | Done 2026-11-21 (D-014 to D-019) |
| 3 Backend API | **Done 2026-11-22 (D-020):** 13 read-only endpoints, every slice verified on real data |
| 4 MVP UI | In progress (see MEMORY.md and PHASE4_UI.md) |
| 5 more leagues · 6 FM import · 7 FM↔real · 8 rich visuals · 9 polish | Not started |

**Real-data state on the user's machine (EPL 2025/26):** league `l_4WFCIZ`, season `2025/2026`, API scope key **`l_4WFCIZ.2025-2026`**. 100 metrics (95 ingested + 5 derived volume metrics). Peer groups (≥ 855 min): **GK 25 · CB 67 · FB 62 · DM 28 · CM 48 · AM 17 (below 20, accepted with the warning) · W 65 · ST 33**; 6/8 split by depth 73 · deeper partner 2 (Bernardo Silva, João Gomes) · formation 1 (Bergvall → CM); **26,693 percentiles**. Schema head on the user's machine: `2f97036a9459` (Phase 3 needed no migration). **Tests after 3e:** 633 on the user's machine (636 after 4b's backend changes).

**Hand-check values (sanity anchors):**
- CLI: Salah 7 goals / 2,148 min = 0.2933 per 90; van Dijk 275 clearances / 3,420 min = 7.237; Alisson distribution accuracy 80.99% over 936; Haaland top ST on npxG/90. Rodri on the DM template: 9.5 m in front of his CBs (a 6 by depth); progressive passes 98th, long-ball completion 98th, aerial duel success 98th, interceptions 12th.
- API IDs: Salah `p_1reWwN` (W), Haaland `p_3WzTQX` (ST), Ødegaard `p_3Jf13O` (CM), Rodri `p_0Qmeai` (DM), Guido Rodríguez `p_0WM4rv`.
- API (user's runs, 2026-11-22): Salah's card 2,148 min, 27 matches, 23 starts (22 W, 1 ST), group W 65 at 855; xG 8.16 = 0.342/90 (92nd); pass completion 610/793 (28th). **Salah's W radar** (`/players/p_1reWwN/template`): npxG 88.5, shots 93.1, box touches 94.6, xA 86.9, chances created 86.9, passes into box 96.2, crosses/90 76.2, cross completion 24.2 (of 60), dribbles/90 26.9, dribble success 0.79 (of 63), progressive carries 68.5, carries into box 79.2. **W group npxG top 3:** Brooks 0.4376 (99.2), Mbeumo 0.4179 (97.7), Schade 0.3712 (96.2). **Compare against=W:** Haaland outside, npxG 100, shots 100, box touches 89.2, xA 16.9 (of 65). **min_minutes=600:** W group 72; Salah's npxG 88.2 of 72.

## 3. Next tasks

See the newest session in MEMORY.md and the slice table in PHASE4_UI.md §11 (next: the user's real-data check of 4d-1 and 4d-2, then 4e).

## 4. Code map (`backend/src/scouting/`)

Layers and allowed imports (ARCHITECTURE.md): `cli → ingest, metrics, adapters, db, config, domain` · `api → metrics, db, config, domain` · `ingest → adapters, db, domain` · `metrics → db, domain` · `db → domain` · `adapters → domain, config`. No layer imports `api` or `cli` (`scouting serve` loads the app by import string). (`db/models.py` imports constants from `metrics/registry.py`, a known exception.)

| Module | What it does |
|---|---|
| `config/settings.py` | pydantic-settings: `PITCHAPI_API_KEY` (SecretStr), `DATABASE_URL` (default `sqlite:///data/scouting.db`), `RAW_DB_PATH`, `SYNC_MAX_RPS`, `LOG_LEVEL`; reads `../.env` and `.env` |
| `adapters/pitchapi/` | `client.py` (own httpx client, D-009), `raw_store.py` (raw.db), `cache.py` (`CachedFetcher`, offline mode), `schemas.py` (raw response models) |
| `domain/positions.py`, `domain/names.py` | Roles, `FORMATION_ROLES`, `PEER_ROLES` (8), `role_for`; `search_name()` |
| `db/models.py` | All tables; `player_scope` has `peer_method`, `depth`, `depth_starts`, `partner_gap`, `partner_starts` |
| `db/queries.py` | Read queries for CLI and API: `player_season` (`PlayerSeason`, `SeasonStatLine`, `GroupInfo`), `peer_ranking`, `metric_coverage`, `_main_teams`…; Phase 3: `scope_key`, `ScopeSummary`, `scope_summaries`, `find_scope`, `search_entries`, `player_id_for`, `player_extras`, `player_matches`, `group_view` (`GroupView`/`GroupMember`/`GroupStat`, optional `min_minutes`) |
| `db/reports.py`, `db/checks.py` | `checksum()`, `formation_report()`; read-only data checks (2c, 2e) |
| `ingest/…` | Sync: match list, one match, season loop, profiles, metric/formation tables from code |
| `metrics/registry.py` | **100 metrics** (`MetricDef`: `is_fraction`, `is_model_output`, `direction`, `value_is_rate`, `volume_of`, `outcome`…), `BY_CODE`; since 4b `CATEGORIES`, `CATEGORY_OF`, `DISPLAY_ORDER` |
| `metrics/aggregate.py` | `aggregate_season`: season stats, volumes, roles, 6/8 split, percentiles |
| `metrics/depth.py` | The 6/8 rule (D-018): `DEPTH_CUT_M`, `PARTNER_GAP_M`, `MIN_DEPTH_STARTS`, `PITCH_LENGTH_M`; `classify`, `is_borderline` |
| `metrics/percentiles.py` | `midpoint_percentile`, `build_percentiles`, `rank_against`, `basis_for`, `SMALL_GROUP` (20); Phase 3: `eligible_value`, `MIN_MINUTES_FLOOR` (90), `LiveGroup`, `live_group` (any threshold, reproduces the stored percentiles) |
| `metrics/templates.py` | `Template`, `builtin_templates`, `check_template`, `apply_template`, `missing_reason`, `stat_reason` |
| `mappings/position_templates.toml` | The 8 built-in templates (user's picks) |
| `api/app.py`, `deps.py`, `errors.py` | App factory (read-only engine, schema check, CORS, routers, `install_openapi` without 422s); session, `aggregated_scope`, `player_in_scope`, `search_index`; `ApiError`, envelope, `ERROR_RESPONSES` / `SCOPED_ERROR_RESPONSES` |
| `api/schemas.py` | Pydantic response models = the contract |
| `api/mapping.py` | `provenance`, `group_out`, `basis`, `rate_scale`, `stat_line_out`, `empty_line_out`, `metric_codes`, `check_role`, `find_template`, `MAX_METRICS` (14) |
| `api/ranking.py` | `custom_threshold`, `season_at`, `rank_in` (members vs outsiders) |
| `api/search.py` | `normalize`, `PlayerIndex.search` (tiers 100/97/95/≤94, cut 75) |
| `api/routes/` | `meta`, `scopes`, `metrics`, `templates`, `players` (search, card, stats, matches, template), `groups`, `compare` |
| `cli/main.py` | Typer app (see §6) |

Other: `migrations/`, `scripts/`, `spikes/`, `tests/` (`tests/conftest.py` builds a three-match fixture season and has the `api_db` fixture; fixture groups GK 4, FB 2, W 2, ST 2 at 45 min; players `p_CST01`/`p_AST01` strikers, `p_BAM01`/`p_AAM01` wingers, `p_CGK01`/`p_BGK02` (180 min) and `p_AGK01`/`p_AGK02` (90) keepers, `p_AGK03` a 5-minute keeper, `p_ASB01` a sub with no role; scope key `l_FIXT01.2025-2026`). API tests: `tests/unit/api/test_api_meta.py`, `test_api_search.py`, `test_api_players.py`, `test_api_groups.py`, `test_api_compare.py`; `tests/unit/metrics/test_live_percentiles.py`; snapshot `tests/unit/api/openapi.json`. Frontend: `frontend/` (layout in PHASE4_UI.md §8).

**User's migration chain:** … → `6d3199ae2a37` (season aggregates) → `ae6cea2aa889` (percentiles) → `5019ed9e4215` (heatmap depth) → `2f97036a9459` (dm peer role). Phase 3 needed no migration.

**Dependencies added in Phase 3** (the user ran `uv add`): fastapi 0.165.0 (starlette 1.10.0), uvicorn 0.54.0, rapidfuzz 3.14.6.

## 5. Rules that must not break

- **Null ≠ 0** in storage, maths and API responses (JSON `null`). No row = metric doesn't apply or no data. A NULL's season meaning comes only from the registry's `season_null`, set from evidence (`xgot`, `was_fouled`: D-016).
- **Per-90 uses `/players` minutes** (full match = 90, D-010). Exposure minutes are per metric.
- **Fractions: rate = Σ successes ÷ Σ attempts**, never an average of percentages. Keeper rates are stored as rate × weight (the API shows only their rate, `rate_scale` percent/metres). Success-rate metrics have derived volume siblings (`*_count`) ranked per 90 (D-019).
- **`passes` includes crosses; advanced `chances_created` == `key_passes`**; `/players` `chances_created` is the one templates use. Never add overlapping metrics together.
- **One source per overlapping stat**; never mix providers' models; xA and xAG are never combined.
- **Deterministic, idempotent rebuilds:** timestamps from data; `report checksum` equal across re-runs.
- **Percentiles:** midpoint formula, stored raw (UI flips `direction = lower`), per-metric eligibility, ineligible = no row, `ranked_among` stored, warn under 20. **On-the-fly percentiles** (`live_group`) use the same rules and must reproduce the stored ones at the stored threshold. **Outsiders are ranked against members only, never added** (user, D-020).
- **Templates:** process metrics only, 8–14 metrics, one per peer role (D-015, D-019).
- **6/8 split (D-018):** CB reference, 14 m cut, deeper partner ≥ 2 m over ≥ 5 starts, formation fallback. Calibrated on EPL 2025/26 only. The UI's depth display must be removable (done in 4b: "Show depth details" toggle).
- **API (D-020):** read-only connection, never calls PitchAPI, never imports `adapters`; provenance in every response; error envelope with stable codes; any contract change regenerates `openapi.json` deliberately.
- **SQLite migrations:** plain string server defaults only; never add or change a CHECK on a referenced table (ERRORS.md).
- **API key server-side only; never log it.** Never commit `.env`, `backend/data/`, `backend/spikes/data/` (D-007).
- **Never invent API fields or FM formats.** Verify against real samples.

## 6. CLI (`uv run scouting …`, from `backend/`) and the API

- `sync matches | match | season | profiles`; `aggregate --league --season`; `inspect appearance | player NAME_OR_ID [--metric X …] [--matches] [--template]`; `report formations | peers --role --metric | thresholds | depth | templates | checksum`.
- **`serve [--port 8000] [--reload]`**: the API on `http://127.0.0.1:8000/api/v1`, reference at `/docs`. Every data endpoint takes `scope=l_4WFCIZ.2025-2026`. Endpoints: `/health`, `/scopes[/{key}]`, `/metrics[/{code}]`, `/templates[/{id}]`, `/players/search?q=`, `/players/{id}`, `/players/{id}/stats`, `/players/{id}/matches?metric=`, `/players/{id}/template`, `/groups/{role}`, `/compare?players=a,b`. `min_minutes=` (≥ 90) on stats/template/groups/compare. Search with spaces: `curl -sG … --data-urlencode "q=E. Haaland"`.
- **When to re-run what:** registry or 6/8 rule change → `aggregate`; formation mapping or absence policy → `sync season --offline --renormalize`; new endpoint/season → online `sync season`; template change → nothing (`report templates`). The API needs no restart after `aggregate`; restart it after a migration.

## 7. How the user works

- **Plan before code.** Short design with 2–3 options and a recommendation; wait for "go". "Talk me through / walk me through / describe what we're doing / let's discuss first" means discussion only. Answers often come as letters or "recommended"; a list of answers counts as the go-ahead for that slice. Ask when an answer is ambiguous; the user asks for expansion when an option is unclear.
- **The user makes the product calls and gives reasons** (e.g. "first player's template … the user can change it in the UI"; "don't want FM players with bananas stats skewing groups"). Record their reasons in DECISIONS.
- **Approved multi-step work comes one step at a time, each explained.**
- **Since 2026-12-19 (Claude Code):** edits go straight into the repo on a branch per slice; the user reviews `git diff`; never commit or push unless asked; never hand-edit `pyproject.toml`/`uv.lock`/the npm lockfile (propose `uv add` / `npm install`); never touch `data/`. Don't run `ruff format`/`ruff check --fix` over whole folders (it also "fixes" their `config/settings.py`). (Before the move: zips of changed files that the user unzipped.)
- **They generate and run migrations themselves.**
- **Terminal steps:** one copy-pasteable block per step; **no `#` comments and no `<placeholders>`** (zsh). macOS. Give expected results.
- **Concise, direct, explain the "why".** Flag issues once, then respect their call. Defer what they defer ("later" → backlog).
- **Docs:** after each slice or phase (or when asked), update PLAN/DECISIONS/SCHEMA/MEMORY/CONTEXT (and the phase design doc) in `docs/` (read before writing).
- **Templates are theirs to pick** (D-015). **Football judgement is theirs, but provisional.**
- **Known leftover, not ours to fix unasked:** `config/settings.py` has no final newline (ruff W292); the spikes and one old migration have lint warnings.
