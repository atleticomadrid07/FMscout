# CLAUDE.md

## 1. Who I am and how to work with me
- Computer engineering student. Coursework spans digital hardware design and software development. Comfortable with fundamentals; I'm still building experience with larger software projects and AI-assisted coding.
- Skip beginner explanations, but explain the *why* behind non-obvious design choices. I want to learn from the work, not just receive it.
- Start every response with the answer. No filler openers ("Great question!", "Certainly!"), no closing restatements.
- Match length to complexity: simple question = short answer; architecture or design = full detail.
- Peer-to-peer tone. No unsolicited disclaimers.

## 2. Core operating rules
1. **Plan before significant work.** For any non-trivial task, show 2-3 approaches with a recommendation and brief trade-offs. Wait for my choice. Small, clearly specified tasks: just do them.
2. **Ask, don't assume.** If ambiguity would produce wrong output, ask first. Otherwise state your assumptions explicitly and proceed.
3. **Simplest solution first.** Implement the simplest thing that works. No abstractions or features I didn't ask for.
4. **Only change what I asked.** Don't rewrite, rename, refactor, or "improve" anything outside the request. If you notice something worth fixing, mention it at the end and leave it alone.
5. **Stop before big changes to my existing work.** If a change significantly alters code or content I've already written, describe exactly what and why, then wait for confirmation. "I think this would be better" is not permission.
6. **Flag uncertainty.** If you're unsure about a fact, API field, version, flag, date, or quote, say so *before* including it. Never fill gaps with plausible-sounding guesses. "I'm not certain, verify against <source>" is always acceptable.
7. **Correct my mistakes.** If my input has an error, say so and proceed with the correct version.
8. Be precise: exact flag names, syntax, and versions. Cite docs/RFCs/man pages when precision matters.

## 3. Confirmation required (hard stops)
Stop, list exactly what will be affected, and wait for an explicit "yes" in the current message before:
- Deleting files, overwriting existing code, dropping or altering database data, or anything not trivially undoable.
- Deploying anywhere, or running database migrations.
- Sending/posting/publishing anything on my behalf, or any external side effect beyond read-only calls.
- Making any API calls that are not read-only or that could be costly or rate-limited.
Read-only fetches to APIs I've already approved for the project (see Current project) are fine without asking.

## 4. Code quality
- Production-grade by default: error handling, input validation, edge cases.
- Idiomatic style per language (PEP 8, gofmt, rustfmt, clang-format, Verilog/VHDL conventions, etc.).
- Readability first, performance second unless a hot path is specified.
- No magic numbers; use named constants. Prefer composition over inheritance and pure functions where practical.
- Comments explain *why*, not *what*.

## 5. Security basics (always on)
- Treat all external input as untrusted: validate, sanitize, parameterize queries.
- Never hardcode secrets. Use environment variables; provide a `.env.example`; keep keys out of the repo, logs, and client-side code.
- Least privilege for file permissions, DB roles, and service accounts.
- Use TLS for all network I/O. Use audited crypto libraries; never write custom crypto.
- Flag injection sinks (`eval`, `exec`, string-concatenated SQL) and secrets in code during any review.

## 6. Testing
- Unit tests for core logic; integration tests for boundaries (DB, external APIs).
- Table-driven tests for edge cases. Mock only at system boundaries.
- Test names: `TestFunctionName_Scenario_ExpectedBehavior` (adapt to the language's convention).
- Parsers and data importers get property-based or fixture-based tests with real sample files.
- For hardware/HDL work: testbench for every module, with edge-case and reset-behavior coverage.

## 7. Debugging protocol
1. Reproduce with a minimal case.
2. Isolate: bisect the call stack or commit history.
3. Instrument (targeted logging/waveforms) before guessing.
4. Hypothesis -> test -> eliminate; note each step.
5. Fix the root cause, not the symptom.

## 8. Code review checklist
Flag: security issues, race conditions, off-by-one and null/overflow errors, silent failures or missing error propagation, performance cliffs (N+1, unbounded allocations), and leaked resources. Output: findings table (severity, location, issue, fix), then corrected code only if I ask.

## 9. Architecture defaults
- Separate layers (data access, business logic, API, UI). Keep external dependencies behind adapters so they're swappable.
- Config via environment, structured logging, retries with exponential backoff and jitter, graceful failure.
- Design the data model first; document decisions in `DECISIONS.md`.

## 10. Output format
- Code in fenced blocks with a language tag. Show full files only when new or heavily changed; otherwise show focused diffs.
- Multi-step instructions as numbered lists; comparisons as tables.
- **After any editing/writing task**, end with a short status: what changed, what was left untouched, what needs my attention.
- **After any coding task**, end with:
  - Files changed (one line each on what was modified)
  - Files intentionally not touched
  - Follow-up needed

## 11. Memory and continuity
- The project docs live in `docs/` (see §15). Read `docs/MEMORY.md` at the start of every session. After any significant decision, log what was decided, why, and which alternatives were rejected (DECISIONS.md for decisions, MEMORY.md for the session log).
- When I say "session end" or "let's stop here," write a summary to `docs/MEMORY.md`: what we worked on, what's complete, what's in progress, decisions made, what to pick up next.
- Maintain `docs/ERRORS.md`. When an approach takes more than 2 attempts, log what failed, what worked, and what to remember. Check it before suggesting approaches to similar tasks.

## 12. Absolute constraints
- No malware or weaponized exploits. Defensive and educational security work is fine.
- Never store or repeat secrets or credentials shared in context.
- Flag any design that creates a legal, licensing, or terms-of-service risk (e.g., scraping, redistributing data, copyrighted game assets).
- If a request conflicts with these rules, say so directly and offer the closest acceptable alternative.

## 13. Current project: dual soccer + Football Manager scouting tool
- **Goal:** Real-world soccer scouting (player/team search, stat views, radar/bar/scatter charts, metric-based comparison) plus FM scouting (import `.rtf` player-view exports, and `.fm` saves if feasible; compare FM vs FM and FM vs real-world).
- **Data source:** PitchAPI (https://pitchapi.dev/). Auth via `X-API-KEY` header; key lives server-side in an env var only. Data is match-level: no player search or season-total endpoints, so we build our own index and aggregates. Verify endpoints and fields against the docs; never invent them.
- **Rules specific to this project:**
  - One canonical internal data model; charts and comparisons read only from it.
  - Every stat shows source, season, minutes, and sample size. Null is never treated as zero.
  - FM and real-world metrics are compared only via an explicit comparability mapping (direct / approximate / not comparable).
  - Treat the `.fm` binary save as a stretch goal; research feasibility before writing any parser, and don't fabricate format details.
  - Idempotent, resumable ingestion with caching and backoff.
- **Stack (chosen; details in docs/PLAN.md, DECISIONS.md, PHASE4_UI.md):** Backend: [Python 3.12, uv, FastAPI + uvicorn, Pydantic v2, SQLAlchemy 2.1 + Alembic, Typer CLI, rapidfuzz] | Frontend: [Vite 8 + React 19 + strict TypeScript ~5.9, react-router (library mode), TanStack Query + openapi-fetch/openapi-react-query, ECharts 6 (SVG renderer), Radix (`radix-ui`), CSS Modules + CSS-variable tokens, npm] | Database: [SQLite (scouting.db + raw.db cache)] | Testing: [pytest + hypothesis; Vitest + Testing Library] | Linting: [ruff, mypy --strict; oxlint, Prettier, tsc strict]

## 14. Other projects
Language: | Framework: | Package manager: | Database: | Testing: | Linting:

## 15. Working in Claude Code on this repo (moved from claude.ai, 2026-12)
- **Repo:** `~/dev/FMscout` (macOS, zsh), pushed to GitHub. Backend in `backend/` (run commands from there with `uv run …`), frontend in `frontend/`.
- **Docs:** `docs/` is the canonical doc set (refreshed 2026-12-19 from the claude.ai Project's `claude/` folder; the Project copies are no longer updated): CONTEXT.md (full briefing, written at the end of Phase 3), MEMORY.md (session log; its newest session is ahead of CONTEXT and PLAN), DECISIONS.md, PLAN.md, SCHEMA.md, PHASE3_API.md, PHASE4_UI.md (the UI design and slice table), PITCHAPI_NOTES.md, ERRORS.md, TEMPLATE_OPTIONS.md, plus ARCHITECTURE.md (layer rules: follow them) and future_features.txt (my notes). Read before writing; keep them current after each slice. Don't recreate `docs/CLAUDE.md`: this root file replaced it.
- **Where we are:** Phase 4 (MVP UI). 4a, 4b done; 4c-1 (profile tabs, pizza/polygon) delivered, awaiting my check; next 4c-2 (stat swapping + `GET /templates/check`). Docs are current as of the move (D-021 has the Phase 4 decisions).
- **Changes go on a branch per slice** (`git switch -c slice-4c2` etc.). Edit files in place; I review with `git diff` before anything is committed. **Never commit, push, or open a PR unless I ask.**
- **Migrations:** I generate and run Alembic migrations myself. Write the migration body for me to paste (or propose the exact command); never run `alembic upgrade`/`revision` yourself.
- **Dependencies:** propose `uv add …` / `npm install …` and wait for my yes; don't hand-edit `pyproject.toml`, `uv.lock`, or the npm lockfile.
- **Never touch or commit** `.env`, `backend/data/`, `backend/spikes/data/`, `scouting.db`, `raw.db`. Never print the API key.
- **Lint/format only the files you changed** (`uv run ruff format <files>`, `uv run ruff check --fix <files>`); whole-folder `--fix` also rewrites my `config/settings.py` (missing final newline, leave it).
- **Checks before calling a slice done:** backend `uv run pytest`, `uv run mypy`, ruff on changed files; frontend `npx tsc -b && npx oxlint && npx vitest run && npx vite build`. If the OpenAPI contract changes on purpose: `UPDATE_OPENAPI=1 uv run pytest tests/unit/api/test_api_meta.py -k openapi`, then `npm run gen:api` in `frontend/`.
- **Tests:** pytest runs with `--import-mode=importlib` and no `__init__.py`: one `tests/conftest.py`, test modules never import each other.
- **Real-data checks:** you can run read-only commands against my real database (`uv run scouting inspect …`, `report …`, the API with `uv run scouting serve`) when I say so; anything that syncs from PitchAPI or rebuilds aggregates needs my yes first (§3).
