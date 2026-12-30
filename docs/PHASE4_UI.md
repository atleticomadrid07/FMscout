# PHASE4_UI.md: MVP UI design

Status: **approved 2026-11-23 ("All recommended : Go"); 4a to 4c-2 built and accepted, 4c-3 built and merged 2026-12-19, 4d-1 (Groups page) and 4d-2 (profile Charts and Scatter tabs) built 2026-12-21/23, checked by the user and merged 2026-12-24 (the Charts tab's look is to be redone after the MVP, PLAN backlog); work continues in Claude Code in the repo (2026-12-19).** Changes since the draft are listed in §12. Settled in the discussion (2026-11-22/23): ECharts; pizza plots, layered polygon (radar) charts for comparisons, scatter plots, bars; left menu; players only (all team pages in Phase 5); custom templates option (a) now; UI rules start as defaults and get tuned; light/dark plus ~8 preset colour themes wanted, presets not MVP unless easy.

## 1. Goal and exit criterion

A local web UI over the Phase 3 API: search players, a player profile (header + tabs: pizza/polygon, stat table, charts, scatter, form), group views (rankings, scatter, distributions) and comparisons (2–6 players, layered radar, bars), all with position templates and stat swapping. **Exit criterion (PLAN): MVP done** — every page works on EPL 2025/26, its numbers match the API (and so the CLI), and the UI rules below hold.

**Not in Phase 4:** team pages and team search (Phase 5), FM (Phase 6–7), shot maps / heatmaps / pass networks (Phase 8), saved templates on a server, the preset colour themes, level 3 profile layouts (§12), hosting.

## 2. Rules it inherits

- **The UI only talks to our API** (`/api/v1`), never PitchAPI, and holds no secrets. (Exception: player photos load from PitchAPI's image CDN via `image_url`; no key involved.)
- **Every chart and stat shows its provenance:** season, peer group (role, size, minimum minutes), `ranked_among`, source; a small-sample warning under 20; "model" badges on xG/xA/xT/VAEP; `stored: false` shown as "custom threshold".
- **Null is not zero:** missing values are gaps (an empty wedge with "—", a stat left off the polygon and listed under it, a "—" in tables), never 0.
- **Percentiles are stored raw; the UI flips lower-is-better metrics for display** and marks them (↓); `direction: none` metrics are drawn neutral (~, grey).
- **Cross-group views are labelled:** `same_group: false` (a template for another position) and `outside_group: true` (compare) are visible on the chart, not only in a tooltip.
- **The 6/8 depth display is toggleable** (D-018).
- **Charts never fetch data or hold metric lists:** they receive data and a template (§6), so the same components serve FM players later.

## 3. Pages and routes

Layout: **top bar** (logo, player search, season picker, light/dark toggle) + **left menu** (Home, Players, Groups, Compare; an FM section later) + content. The URL holds the state (season, players, template, swaps, threshold, tab), so every view is bookmarkable and the back button works.

| Route | Page | Built from |
|---|---|---|
| `/` | **Home:** generic snapshot of what the app offers (no stats); lists only features that exist | — |
| `/players?q=&role=&team=&min=` | **Players:** search results with filters (role, team, minutes) | `/players/search` |
| `/players/:id?tab=&tpl=&swap=&against=&shape=&view=&plots=&min=` | **Player profile (§12):** header card (photo, facts, peer group, threshold) above **tabs**: Overview (pizza/polygon + output tiles), Stats (full table), Charts (distribution strips), Scatter (1–4 scatters with him marked, `plots=` as on the Groups page), Form | `/players/{id}`, `/template` or `/stats?metrics=`, `/matches`, `/groups/{role}` |
| `/groups/:role?tab=&swap=&sort=&plots=&min=` (built, 4d-1) | **Groups:** position picker (`/groups` lists them); tabs **Rankings** (the template's stats, swappable, sorted by a clicked column) and **Scatter** (1–4 scatters, each its own x and y; median lines, labels, click a dot → player) | `/groups/{role}` |
| `/compare?players=&tpl=&swap=&against=&min=` | **Compare:** player picker (2–6); **layered radar** (≤ 3 players) or small multiples (4–6); **percentile bars** (grouped); table; "rank everyone against" selector; same template/swap controls as the player page | `/compare` |

Every route takes `scope` from the season picker (kept in the URL as `?s=l_4WFCIZ.2025-2026`; default: the newest scope from `/scopes`). A 503 from the API shows a banner ("database out of date: run the migration") instead of broken pages.

## 4. Chart components (ECharts unless noted)

| Component | Input | Notes |
|---|---|---|
| `Pizza` (built, 4c-1; clickable since 4c-2) | one player's template rows + group | Polar bars: one wedge per metric, length = percentile (flipped if lower-is-better), colour by section, grey track to 100 (hoverable and clickable, so short and empty wedges work), labels outside ("Label ↓ / 88th"); "—" for nulls; section legend; group and sample size underneath |
| `Polygon` (built, 4c-1; clickable since 4c-2) | same rows | Radar, same clockwise order as the pizza; labels are clickable and show the stat's details on hover; stats with no percentile are left off and listed under the chart |
| `LayeredRadar` | 1–3 players × the same metrics (pct, value, group, outside flag) | Percentile axes 0–100, semi-transparent polygons, legend toggles players; tooltip shows real values; when groups differ, a note + "rank everyone against" shortcut; outsiders marked |
| `PercentileBars` | rows of (metric, pct, value) for 1–6 players | Horizontal bars per metric, grouped by player |
| `GroupScatter` (built, 4d-1/4d-2: `charts/scatterOptions.ts`, cards in `components/ScatterBoard.tsx`) | group rows × two metrics, the viewed player's lines (profile) | Top right is always better (a lower-is-better axis is reversed, marked ↓); dashed median lines; only members with a percentile on both stats (others counted under the chart); the best 5 on both together and the best on each named, labels facing the middle; click → player. On a profile he's drawn from his own lines, always named, larger, in `--series-2`, hollow when he isn't a member (another position or under the minutes: not in the medians) |
| `DistributionStrip` (built, 4d-2: `panels/StripsPanel.tsx`, **plain HTML, not ECharts**, so rows reflow on a phone) | group values on each template stat (with the Overview's swaps), his line | Every ranked member as a dot on the stat's own scale, worst left, best right; him larger (hollow when outside); his percentile and value (or why not) at the end of the row; hover a dot for name and value, click → player. The Charts tab is strips only (D-024) |
| `FormLine` | per-match values + rolling average | Gaps for null matches; opponent/score in the tooltip |
| `RankingsTable` (built, 4d-1: `pages/groups/RankingsTab.tsx`) | group rows | Plain table, value + percentile per cell, the player column sticky, scrolls sideways; the API sorts (best first, as `report peers`) |

Shared: `charts/EChart.tsx` (init with the SVG renderer, ResizeObserver, `setOption(notMerge)`, dispose, `role="img"` + aria-label), `charts/tokens.ts` (reads the CSS tokens so charts follow the theme), `charts/echarts.ts` (registers only the parts used); `ModelBadge`, `DirectionMark`, `GroupBadge`, `PercentileBar`, provenance footer.

## 5. Data flow

```
openapi.json (backend snapshot) ──openapi-typescript──► src/api/schema.d.ts (generated types)
                                                              │
openapi-fetch (typed client, base /api/v1) ── openapi-react-query (TanStack Query hooks)
                                                              │
pages (route params → hooks) ──► view models (pure functions: flip, gaps, template) ──► panels / chart components
```

- **Types generated from the committed snapshot** (`backend/tests/unit/api/openapi.json`) with `npm run gen:api`; a backend contract change → regenerate → TypeScript errors show every place the UI must change.
- **Typed requests:** `openapi-fetch` + `openapi-react-query`.
- **Dev server:** Vite on `localhost:5173` with a proxy for `/api` → `127.0.0.1:8000`. Two terminals: `uv run scouting serve` and `npm run dev`.
- **View models are pure functions** (`viewmodels/statLine.ts`, `profileChart.ts`, `sixOrEight.ts`; chart options in `charts/profileOptions.ts`), tested with Vitest. Charts stay dumb.

## 6. The template layer (custom templates, option (a))

- A **template** in the UI = `{id, label, peer_role, sections: [{name, metrics}]}` — the same shape the API's `/templates` returns. Every view takes one; none holds its own metric list.
- **Sources:** built-ins from `/templates`; **edited** = a built-in + swaps. (Option (b), 4g: saved templates in browser storage, a third source; nothing else changes.)
- **Swapping (built, 4c-2):** click a wedge or label, or **Edit stats** → a chip per stat (the keyboard route, and the only one to stats the polygon leaves out) → a popover lists metrics that apply to the template's position (registry `applies_to`), grouped by category, with search; picking one replaces that slot and keeps its section. Stats already on the chart are listed but not pickable. "Restore" in the picker undoes one swap, "Reset all" every one; changing template clears them. Soft warnings (not blocks): outcome stats are tagged in the picker; `/templates/check` findings (outcome, near-duplicate) show under the chart. The size never changes.
- **In the URL:** `tpl=builtin:W&swap=npxg:xg,shots:sca` (the template's original metric → the one shown), so an edited view is shareable and reload-safe, and a reordered template doesn't change what an old link shows. Swaps that can't work (unknown metric, wrong position, already shown) are ignored (`viewmodels/templateSwaps.ts`).
- **Requests:** an unedited template uses `/players/{id}/template`; an edited one uses `/players/{id}/stats` (every stat: the Stats tab's request, so further swaps need no new one) with the sections from the template; `/groups` and `/compare` take `metrics=` directly. `GET /templates/check?role=&metrics=` gives the warnings (decision 4); it takes a plain metric list, so saved templates (4g) can use it as is.

## 7. Theming

- **Design tokens as CSS custom properties** (background, surface, text, muted, border, accent, grid, baseline, percentile bar, `--series-1..3` for players, `--section-1..5` for pizza sections) on `:root`, with a **light** and a **dark** set, all validated with the dataviz palette script. The chart tokens are read from the CSS and charts re-render on a theme change.
- **Light/dark in the MVP:** follows the system setting by default, toggle in the top bar, remembered in browser storage (`scout.theme`).
- **~8 preset colour themes (first post-MVP slice):** each preset = another token set in both modes; the work is choosing palettes that stay readable and colour-blind-distinguishable.

## 8. Project shape

```
frontend/
  index.html  vite.config.ts  tsconfig*.json  package.json (+ lockfile)  .prettierrc.json
  src/
    main.tsx  App.tsx
    api/        schema.d.ts (generated) · client.ts
    state/      scope.ts (season in the URL)
    theme/      tokens.css · base.css · theme.ts · ThemeContext.tsx
    lib/        small helpers (ordinal, initials, plural, useStoredBoolean)
    viewmodels/ pure functions feeding tables and charts (+ tests)
    charts/     EChart wrapper · tokens · profileOptions (pizza, polygon) · later scatter/bars/strip/form
    panels/     types · registry (PANELS, TABS) · ProfileChartPanel · OutputPanel · StatsPanel
    components/ AppShell · TopBar · SideMenu · SearchBox · SeasonPicker · HealthBanner · Status · Badges · PercentileBar · PlayerAvatar
    pages/      HomePage · PlayersPage · PlayerPage (+ player/: header, 6/8, coverage, threshold, stat table) · placeholders
```

Delivery: zips of changed files with `frontend/…` paths; `package.json` + lockfile shipped when dependencies change, the user runs `npm ci`; `node_modules` is never shipped.

## 9. Testing

- **Vitest** for the pure logic: direction flip, null → gap, ordinals, template swaps and URL round-trips, chart options (pizza series, polygon order and missing stats), rolling average, view models against fixture numbers (from the backend tests, not invented).
- **Type check** (`tsc -b`) against the generated API types; oxlint + Prettier.
- **Real-data checks per slice:** the user opens the page on EPL 2025/26; numbers must match the API/CLI.

## 10. Decisions (all approved 2026-11-23: "All recommended : Go")

1. Styling: CSS Modules + CSS-variable tokens.
2. Accessible primitives: Radix (`radix-ui` package; Tabs and ToggleGroup from 4c-1, Popover in 4c-2).
3. Router: React Router (library mode).
4. Backend `GET /templates/check` for the swap picker's warnings (now in 4c-2).
5. Saved templates (option b) as the last MVP feature slice (4g).
6. Tokens + light/dark in the MVP; ~8 presets first post-MVP.
7. Package manager: npm.

Recorded as **D-021** in DECISIONS.md.

## 11. Slices (one zip each, explained; "go" before each)

| Slice | Builds | Done when |
|---|---|---|
| 4a ✅ | Scaffold, proxy, generated API types + typed client, app shell, tokens + light/dark, season picker, 503 banner, search box | Verified 2026-11-28 |
| 4b ✅ | Player page: header (photo), facts, 6/8 block, coverage, threshold, stat table by category (per 90 / totals, ordinal percentiles); generic home | Verified 2026-11-28/29 |
| 4c-1 ✅ | Profile header + Radix tabs (Overview, Stats); panel architecture; ECharts wrapper + chart tokens; pizza (default) ↔ polygon toggle; template select; Output panel | Salah's Overview shows the W pizza = his W radar numbers; Polygon keeps the same stat order; Stats tab = the 4b table |
| 4c-2 ✅ | Stat swapping: click a wedge/label or "Edit stats" → Radix popover picker (grouped, searchable), swaps in the URL (`swap=npxg:xg`), `GET /templates/check` | Swapping a stat redraws, survives a reload, and a goals swap shows the outcome warning |
| 4c-3 (built) | Rank against another position on the whole profile: `against=` on `/stats` and `/template`, the template sets it, a header menu overrides it | Haaland with the Winger template: npxG 100th, shots 100th, box touches 89th, xA 17th of 65 Ws, as in the 3d `/compare` check |
| 4d-1 ✅ | Groups page: position picker, Rankings tab (template columns, swaps, sort), Scatter tab (1–4 scatters, `GroupScatter`) | W group npxG × xA: 65 dots, Brooks/Mbeumo/Schade labelled top-right as in `report peers`; rankings match `report peers` |
| 4d-2 ✅ | Player **Charts** tab (`DistributionStrip` per template stat) and **Scatter** tab (1–4 scatters like the Groups page, kept in the URL; the player marked in his group, also when ranked against another position) | Salah's strips and scatter dot match his Stats tab and `/groups`; added scatters survive a reload |
| 4e-1 (built) | Compare page without charts (D-026): player picker (search + "Compare" on the profile), `players=` in the URL, table, "rank against" menu (default: each in his own position), threshold, template (first player's; switch per chip) and swaps | Salah + Mbeumo + Haaland against W: Haaland marked outside, numbers as in the 3d curl |
| 4e-2 (built) | Compare charts: Radar / Bars switch above the table; `LayeredRadar` (≤ 3), small multiples (4–6), grouped `PercentileBars` | The radar and bars match the table; Haaland's outline dashed and labelled against W |
| 4f | **Form** tab (`FormLine`); home additions (only features that exist) | Salah's shots per match match `/matches` (gaps where null) |
| 4g | Saved templates (option b) + **level 2 custom layouts** (pick and order the Overview panels; browser storage) | Save, reload, pick it again; rename/delete; export/import; a custom Overview survives a reload |
| 4h | Close-out: README frontend section, docs, a final pass on the UI rules, bundle splitting if needed | MVP done |

## 12. Changes since the draft (2026-11-28/29)

- **Home is generic** (user, 2026-11-28): a snapshot of what the app offers, no stats, only features that exist. The "top 5 per position" idea is dropped for now.
- **Home refresh** (user, 2026-12-24, D-025): replaces the line above. Count-up season figures, a rotating spotlight of curated players from a snapshot file (`npm run spotlight`; no requests per visit), hover cards. Built on branch `home-refresh` before 4e.
- **Player photos** from `image_url`, initials as the fallback. The user confirmed PitchAPI's terms allow images, caching and hosting (2026-11-29; D-007 update pending).
- **Percentiles shown as ordinals** ("88th") with the group named in the column header ("Percentile vs 33 STs"); "(N ranked)" only when it differs from the group size. Replaces "95 of 33", which read as a rank.
- **Profile = header + tabs** (user, 2026-11-29): main info on top; tabs Overview · Stats · Charts · Scatter · Form. **Scatter is its own tab** (many metric pairs to explore).
- **Pizza is the default profile chart, toggleable to a polygon** (`shape=radar`). Both read clockwise from the top in the same order. The polygon leaves out stats with no percentile and lists them underneath.
- **Panel architecture:** every profile chart/table is a panel (`PanelContext {player, scope, minMinutes}` → component, size full/wide/narrow); a tab is a list of panel ids. **Level 2** custom layouts (user-chosen panel lists) are in the MVP (4g); **level 3** (drag-and-drop grid, resizing) is post-MVP.
- **4c split** into 4c-1 (profile, tabs, pizza/polygon) and 4c-2 (stat swapping + `/templates/check`).
- **4c-2 (2026-12-19, D-022):** swaps keyed by metric, not slot; the "Edit stats" chips; details in §6.
- **4c-3, ranked against another position (user, 2026-12-19, D-023):** choosing a position's template also ranks the player against that position's group; a "Ranked against" menu in the header overrides it (`against=ST` in the URL, only when it differs from what the template implies). It covers the whole profile: chart, Stats tab, Output tiles. He's never added to the group, and the header and chart caption say "outside his position". Keepers and outfield players don't mix: neither menu offers the other kind, and such a URL is ignored. Logic in `viewmodels/rankGroup.ts`; panels get `against` in `PanelContext`.
- **Section colours** `--section-1..5` per mode, validated (adjacent and wrap-around pairs); section legend under the pizza; text never uses series colours.
- **4d split (user, 2026-12-21, D-024):** 4d-1 is the Groups page, 4d-2 the profile's Charts and Scatter tabs. Groups has Rankings and Scatter as tabs; **more than one scatter** (up to 4, `plots=npxg:xa,shots:sca`); columns start from the position's template (swaps as on the profile); the Charts tab is dot strips only (no percentile bars: the pizza and the Stats tab already show them); top right is always better.
- **4d-2 (user, 2026-12-23):** scatters can be added on the profile too, **kept in the URL** (`plots=`; recommended option A): they survive reload, back and a shared link; opening another player starts from the default. Remembering them per position across players (browser storage) is for 4g, with saved templates. The scatter cards are one shared component (`components/ScatterBoard.tsx`) for both pages. Both tabs use the profile's group (his own or `against`) and template (with swaps).
- **Bundle size:** ~0.9 MB minified (~295 kB gzipped) with ECharts' bar/radar/polar parts, ~1.03 MB (~341 kB) with the scatter parts (4d-1); lazy-loading chart tabs is a 4h task if it matters.
