# MEMORY.md: session log

**For a full briefing in a new session, read CONTEXT.md first, then the newest session below** (it may be ahead of CONTEXT/PLAN, which are updated at decision points). Decisions and their reasons are in DECISIONS.md; the data model is in SCHEMA.md; phase status is in PLAN.md; the API as built is in PHASE3_API.md; the UI design is in PHASE4_UI.md; PitchAPI facts are in PITCHAPI_NOTES.md; past mistakes are in ERRORS.md.

## Session 2026-11-18 → 2026-11-20 (Phases 0, 1 and most of 2)

- Phase 0: spike, PitchAPI field inventory, schema approved (D-001 to D-011).
- Phase 1: slices 1a–1d. EPL 2025/26 fully loaded and verified (D-012, D-013).
- Phase 2, slices 2a and 2b (D-014); template principle (D-015); CONTEXT.md written.
- **Decided, not yet in a D-entry:** hosting stays local for now (noted under D-007; superseded 2026-11-29, see below); Claude maintains the `claude/` doc set (top-level copies' status unconfirmed).

## Session 2026-11-20 (evening): slice 2c (done, D-016)

## Session 2026-11-21: slices 2d (D-017, D-018) and 2e (D-019) — PHASE 2 DONE

- Final: groups GK 25 · CB 67 · FB 62 · DM 28 · CM 48 · AM 17 · W 65 · ST 33; 26,693 percentiles; 554 tests on the user's machine.
- User's migration IDs: heatmap depth `5019ed9e4215`, dm peer role `2f97036a9459`.

## Session 2026-11-21/22: Phase 3 (backend API) — PHASE 3 DONE (D-020)

- 3a–3e built and verified on EPL 2025/26 (details in D-020, PHASE3_API, CONTEXT §2).

## Session 2026-11-22/23: Phase 4 discussion and design; slice 4a

- **Discussion answers:** ECharts; pizza plots + **layered polygon (radar) charts for comparisons**, scatter, bars; **left menu** (top bar: search, season, theme); **players only** (all team pages and team search in Phase 5); custom templates **option (a) now** (swaps in the URL), (b) saved templates later; UI rules "start with defaults and tweak"; **light/dark + ~8 preset colour themes** wanted, presets not MVP unless easy.
- **Design: `PHASE4_UI.md`. User (2026-11-23 17:21): "All recommended : Go"** → (1) CSS Modules + CSS-variable tokens; (2) Radix primitives; (3) React Router; (4) backend `GET /templates/check`; (5) saved templates (b) in 4g; (6) tokens + light/dark in the MVP, ~8 presets first post-MVP; (7) npm. To be recorded as **D-021**.
- **4a (`slice_4a.zip`)** — VERIFIED by the user 2026-11-28. Deviations: TypeScript pinned ~5.9.3 (openapi-typescript peers ^5), oxlint instead of ESLint; vite 8.3.8, react 19.3, react-router 8.5 (library mode), TanStack Query 5.108, openapi-fetch/openapi-react-query, vitest 5.1; package.json + lockfile shipped (`npm ci`).

## Session 2026-11-28: slice 4b (player page) + generic home page + player photos

- **User:** generic home page (no stats, a snapshot of what's offered, only existing features) + the full player page.
- **4b (`slice_4b.zip`)** — **user: "it looks good"**.
  - **Backend:** registry **`CATEGORIES`** (8 display groups), `CATEGORY_OF`, **`DISPLAY_ORDER`**; `/metrics` returns **`category` and `display_order`** (snapshot regenerated). Claude's grouping, the user may retune. Date-dependent test fixed (ERRORS.md).
  - **Frontend:** generic Home; player page (header, facts, starts by role, 6/8 block with toggle `scout.showDepth`, coverage/not-ranked banner, ThresholdControl `min` ≥ 90, StatTable by category with Per 90 / Totals, filter, badges, ↓ / ~ marks, one-hue percentile bar, provenance footer).
- **Photos (`slice_4b_photos.zip`):** `PlayerAvatar` (`image_url` from PitchAPI's CDN, lazy, no-referrer, initials fallback). Not yet seen on real EPL photos.

## Session 2026-11-29: percentile display fix; terms confirmed; Phase 4 profile redesign; slice 4c-1

- **Percentile display fix** (user: "the out of x position makes it difficult to understand"): ordinals ("95th") in the table, the group in the header ("Percentile vs 33 STs"), "(N ranked)" only when it differs. Delivered and accepted.
- **User (2026-11-29): "we can cache the data and host"** → PitchAPI's terms (as the user reports them; not checked by Claude) allow images, caching and hosting. **D-007 to be updated** (it gated hosting on this). Hosting is now possible, not scheduled.
- **Profile redesign (user's answers):** main info at the top, **tabs** below (Overview · Stats · Charts · Scatter · Form); **pizza default, toggleable to polygon**; **scatter is its own tab**; **level 2 custom layouts in the MVP (4g), level 3 (drag-and-drop) after the MVP**; 4c split into **4c-1** and **4c-2** ("Ok"). Recorded in PHASE4_UI.md §11–12.
- **4c-1 (`slice_4c1.zip`, `frontend/src` + package.json + lockfile; new deps `echarts` ^6.1, `radix-ui` ^1.8.1)** — delivered, awaiting the user's check. Profile header card + Radix Tabs (`tab=`); panel architecture (`panels/`: types, registry PANELS/TABS, ProfileChartPanel, OutputPanel, StatsPanel); ECharts wrapper (SVG), chart tokens from CSS, `--section-1..5` (validated both modes); pizza (polar bars, grey track, section legend, half-wedge start offset) ↔ polygon (`shape=radar`, same clockwise order, missing stats listed not drawn as 0); template select (`tpl=`); Output tiles (goals/xG/assists/xA + Goals − xG; keepers: saves, conceded, goals prevented, xGOT faced); `lib/plural.ts` ("1 match"). 23 Vitest tests (11 files); backend unchanged (636 expected).
- **Next: 4c-2** (stat swapping: wedge click → Radix popover, `swap=` in the URL, `GET /templates/check` backend + tests + snapshot).

## 2026-12-19: moved from claude.ai to Claude Code

- Work continues in Claude Code inside `~/dev/FMscout` (branch `Phase-4` at the move). The repo's `docs/` now holds the current doc set (copied from the claude.ai Project's `claude/` folder) and is canonical from here on; the old `docs/CLAUDE.md` became the root `CLAUDE.md` (with §15: how to work in the repo).
- **Workflow change:** no more zips. Claude edits files in place on a branch per slice; the user reviews `git diff`; nothing is committed or pushed unless the user asks. The user still runs migrations and approves dependency changes.
- Docs refreshed at the move: D-007 update and D-021 written; PLAN's Phase 4 rows and CONTEXT's header updated (CONTEXT's body is still as of Phase 3).
- Open at the move: the user's check of 4c-1 (if `slice_4c1.zip` was applied), then 4c-2.

## Session 2026-12-19: slice 4c-2 (stat swapping), D-022

- The user accepted 4c-1, then picked 1A, 2B, 3A and 4A for 4c-2. Built on branch `slice-4c2` (uncommitted at the time of writing).
- **Backend:** `GET /templates/check?role=&metrics=`; template findings use metric labels. Snapshot and TypeScript types regenerated. 648 tests.
- **Frontend:** `viewmodels/templateSwaps.ts` (pure swap logic), `components/MetricPicker.tsx` (Radix popover + ARIA combobox), clicks in `EChart` / `clickedItem`, swaps, chips and warnings in `ProfileChartPanel`. 63 tests. No new dependencies, no migration.
- **Checked** in headless Chrome on the fixture season (clicks, keyboard only, reload, back, dark, 390 px). On real data the user confirmed that swaps survive a reload.
- **User's request from that check:** comparing Haaland with wingers should rank him **against the wingers**, not only use the winger template. Built the same day as 4c-3 (D-023), in the same uncommitted branch: `against=` on `/stats` and `/template` (`ranked_season` in `api/ranking.py`), `viewmodels/rankGroup.ts`, `AgainstSelect` in the header. 654 backend and 80 frontend tests; checked in Chrome on the fixture season, not yet on real data.
- **Noticed, not fixed:** at phone width (390 px) the pizza's side labels are cut off (since 4c-1).
- **Next:** the user checks Haaland against wingers, then 4d (Groups page, Charts and Scatter tabs).

## Session 2026-12-21: slice 4d-1 (Groups page), D-024

- The user committed and merged 4c-2 and 4c-3 (PR #7). Whether the Haaland real-data check of 4c-3 matched wasn't said.
- **4d decisions (D-024):** split into 4d-1 (Groups page) and 4d-2 (profile Charts and Scatter tabs); Rankings and Scatter as tabs, **with more than one scatter** (the user's addition; up to 4); columns from the position's template; Charts tab is dot strips only; top right is always better.
- **Removed** `claude_code_handoff.zip` and `slice_4c1.zip` from the repo (user's request; `git rm`, still in history).
- **4d-1 built** on branch `slice-4d1` (uncommitted): `viewmodels/groupView.ts` (plots in the URL, scatter points, medians, labels, value formats), `charts/scatterOptions.ts`, `pages/GroupsPage.tsx` + `pages/groups/` (RankingsTab, ScatterTab, styles); routes `/groups` and `/groups/:role`; ECharts scatter, grid, mark-line and label-layout parts registered. No backend change, no new dependency. 121 frontend tests.
- **Fixed on the way (pre-existing since 4c-1):** charts kept the old theme's colours after the light/dark toggle (ERRORS.md).
- **Checked** in headless Chrome on the fixture season (positions list, sorting by keyboard, scatter add/change/remove, reload, back, dot hover and click, dark via the toggle, 390 px without page overflow). Not yet on real data.
- **Next:** the user checks W npxG × xA (65 dots, Brooks/Mbeumo/Schade named top right) and the rankings against `report peers`; then 4d-2.

## Session 2026-12-23: slice 4d-2 (profile Charts and Scatter tabs)

- **User:** "this looks good so far" (4d-1, before the real-data check); wants **scatters on the profile too, kept on reload** → option A (URL `plots=`), "Recommended - Go". Recorded under D-024.
- 4d-1 is **not committed** (no word to commit): saved as `slice_4d1.patch` + `slice_4d1_newfiles.tar` in the session scratchpad, then branch `slice-4d2` made from the working tree, so both slices are uncommitted on it.
- **Built:** `components/ScatterBoard.tsx` (the Groups page's scatter cards, moved and shared; `pages/groups/ScatterTab.tsx` removed), the viewed player in `scatterOf` (`FocusPlayer`) and `stripsOf` in `viewmodels/groupView.ts`, `panels/useProfileGroup.ts`, `ScatterPanel`, `StripsPanel` (plain HTML strips), tabs Charts and Scatter in `panels/registry.ts`. No backend change, no dependency. 134 frontend tests.
- **Checked** in headless Chrome on the fixture season (scatter tab, add, reload, Charts tab, Winger template → hollow outsider at 100th, dark via the toggle, 390 px, back). Not on real data.
- **Next:** the user's real-data check of 4d-1 and 4d-2 (W scatter; Salah's strips against his Stats tab; Haaland with the Winger template hollow among the Ws), then commits; then 4e (Compare page).
- **2026-12-24:** the user: "the checks look good"; committed and merged both (PR #8). Not a fan of the Charts tab's look: fix after the MVP (PLAN backlog). Next: 4e.

## Session 2026-12-24: home page refresh (branch `home-refresh`), 4e planned

- **Roadmap** given (4e → 4f → 4g → 4h, then Phases 5–9); the user chose to finish the MVP first.
- **4e decisions** (D-026): split 4e-1 / 4e-2; each player in his own position by default; Radar / Bars switch with the table below; search + profile "Compare" button; first player's template, stats swappable.
- **Home refresh** (D-025): option A with the user's caveat (curated players on a rotation, no live requests). Built: `scripts/spotlight.mjs` + `spotlight.config.json` (`npm run spotlight`), `viewmodels/homeSpotlight.ts` (snapshot check, formatting, rotation, count-up), `pages/home/Spotlight.tsx`, `CountUp.tsx`, `lib/useReducedMotion.ts`, motion tokens, new `HomePage` and styles. 166 frontend tests; checked in headless Chrome on the fixture season (rotation 7 s, hover pause, reduced motion, dark, 390 px).
- **Real snapshot written** (user's yes): `npm run spotlight` against the user's API on 8000: Premier League 2025/26, 380 matches, 345 ranked, 8 groups; Salah, Haaland, Mbeumo, Rice, van Dijk, Pickford all matched.
- **Background added** (user's request; D-025): `pages/home/Backdrop.tsx` (`Backdrop` glows + `Pitch`), `Backdrop.module.css`, `--home-bg-*` tokens mixed from the accent. Placement took four tries (ERRORS.md 2026-12-24). Checked at 1440, 1280 and 390, light and dark.
- **Next:** the user's check of the home page; then 4e-1 on `slice-4e`.

## Session 2026-12-28: slice 4e-1 (Compare page, table)

- The user committed and merged `home-refresh` (PR #9); "let's start the next slice" → 4e-1 on branch `slice-4e` (decisions already in D-026).
- **Built:** `viewmodels/compareView.ts` (players in the URL, template choice, rows, best values, ranking note), `pages/ComparePage.tsx`, `pages/compare/CompareTable.tsx` + `Compare.module.css`, `SearchBox` `onPick`/`exclude`/`label`/`placeholder`/`disabled` props, the profile header's Compare link (`PlayerHeader` children). `/compare` route replaces the placeholder. No backend change, no dependency. 202 frontend tests.
- **Checked** in headless Chrome on the fixture season: profile → Compare → add by search (Enter) → own-position note → against W (Cal Striker flagged outside, note names him) → reload, back; 390 px without overflow (after a fix: visually hidden labels inside a scrolling table need a positioned container). Not on real data.
- **Next:** the user's real-data check (Salah + Mbeumo + Haaland against W, Haaland marked outside, numbers as in the 3d curl); then 4e-2 (radar, small multiples, bars).

## Session 2026-12-30: slice 4e-2 (Compare charts)

- **User:** checked 4e-1, "the compare page does work"; wants more Compare functionality after the MVP (PLAN backlog, unspecified: ask what first). 4e-1 still uncommitted: 4e-2 built on the same branch `slice-4e`.
- **Built:** `viewmodels/compareChart.ts` (chart param, radar rows, names, bar rows), `charts/compareOptions.ts` (layered/compact radar, `wrapLabel`), `pages/compare/CompareCharts.tsx` (Radar / Bars switch, small multiples, HTML bars); rows now computed once in `ComparePage` and shared with `CompareTable`. No backend change, no dependency. 223 frontend tests.
- **Checked** in headless Chrome on the fixture season: 3 players against W (outsider dashed and named in the legend, 2 stats listed as not on the radar), Bars in the URL with hollow outsider bars and reasons, 4 players as small multiples (labels clipped until wrapped), dark, 390 px. Found and fixed: two fixture players named "Gus Ten" merged into one legend entry.
- **Next:** the user's real-data check of 4e (Salah + Mbeumo + Haaland against W: Haaland dashed and "(outside W)", bars hollow; numbers as in the table) and commit; then 4f (Form tab).

**Process notes:** run mypy as `uv run mypy src tests` (bare `uv run mypy` has no target). Run `ruff format`/`ruff check --fix` only on changed files (never touch `settings.py`'s missing newline). Tests run with `--import-mode=importlib` and no `__init__.py`: one `conftest.py`, test modules never import each other. Migration paste text goes as `.txt` (never a `.py` in `migrations/versions/`). Frontend checks: `npx tsc -b && npx oxlint && npx vitest run && npx vite build`. Fixture scope for end-to-end checks: `l_FIXT01.2025-2026` (players in `tests/conftest.py`). The user may have their own servers on 8000/5173 (real database): check the ports first and run the fixture pair on 8001 (`scouting serve --port 8001`) and 5174 (a Vite `createServer` script in the scratchpad proxying to 8001); never stop theirs. Dataviz palettes: validate every categorical palette (adjacent pairs, both modes) before shipping. oxlint warns (react/only-export-components) when a component file also exports a helper: put helpers in `src/lib/`. Visually hidden text (`position: absolute`) inside an `overflow: auto` table needs a positioned scroll container, or it widens the page on phones. Scripted edits must match prettier-formatted text (assert each replacement).

## How the user works (summary; full list in CONTEXT.md §7)

- Plan before code; options with a recommendation; wait for "go". "Walk me through / talk me through / describe / let's discuss first" = discussion only.
- One approved slice at a time, each explained; the user generates and runs migrations.
- Terminal steps: one block per step, no `#` comments, no `<placeholders>` (zsh); give expected results.
- Defers things explicitly ("later") — put them in the backlog and don't push them.
- Answers to a decision list count as the go-ahead for that slice; asks for expansion when an option is unclear.
