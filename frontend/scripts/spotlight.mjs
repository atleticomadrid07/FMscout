#!/usr/bin/env node
/**
 * Writes the home page's spotlight snapshot (src/pages/home/spotlight.json) from the running
 * API, so the home page shows real numbers without making a request on every visit.
 *
 *   uv run scouting serve            # in backend/, then in frontend/:
 *   npm run spotlight                # or: SPOTLIGHT_API=http://127.0.0.1:8001/api/v1 npm run …
 *
 * Read-only: GET requests to the local API only (no PitchAPI calls, no key). The players come
 * from scripts/spotlight.config.json: { "name": "...", "metrics": ["npxg", ...] }, where
 * `metrics` is optional (default: his best SHOWN_STATS percentiles in his position template).
 * Fails loudly, writing nothing, if a name is ambiguous or a player isn't ranked: the snapshot
 * must never show a number the API didn't give.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CONFIG = process.env.SPOTLIGHT_CONFIG ?? resolve(HERE, 'spotlight.config.json')
const OUT = process.env.SPOTLIGHT_OUT ?? resolve(HERE, '../src/pages/home/spotlight.json')
const API = process.env.SPOTLIGHT_API ?? 'http://127.0.0.1:8000/api/v1'
const SHOWN_STATS = 3
const MIN_NAME_SCORE = 95 // search: 100 exact, 97 surname, 95 initial + surname; lower is fuzzy

async function get(path, params) {
  const url = new URL(`${API}${path}`)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value))
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`GET ${url.pathname}${url.search}: ${response.status} ${await response.text()}`)
  }
  return response.json()
}

/** The home page's season: aggregated, the current one first, then the latest (as the app). */
function defaultScope(scopes) {
  const ready = scopes.filter((s) => s.aggregated)
  ready.sort(
    (a, b) => Number(b.is_current) - Number(a.is_current) || b.season.localeCompare(a.season),
  )
  if (!ready[0]) throw new Error('no aggregated season: run the aggregation first')
  return ready[0]
}

async function findPlayer(scope, name) {
  const { results } = await get('/players/search', { scope, q: name, limit: 5 })
  const hit = results[0]
  if (!hit || hit.score < MIN_NAME_SCORE) {
    const seen = results.map((r) => `${r.name} (${r.team ?? '?'}, ${r.score})`).join('; ')
    throw new Error(`"${name}": no confident match. Candidates: ${seen || 'none'}`)
  }
  return hit
}

/** Lower-is-better stats are flipped so a higher number always means better. */
function displayPct(row) {
  return row.direction === 'lower' ? 100 - row.pct : row.pct
}

function pickStats(rows, wanted, who) {
  if (wanted?.length) {
    return wanted.map((code) => {
      const row = rows.find((r) => r.metric === code)
      if (!row) throw new Error(`${who}: ${code} isn't in his template`)
      if (row.pct === null) throw new Error(`${who}: ${code} isn't ranked (${row.reason})`)
      return row
    })
  }
  return rows
    .filter((r) => r.pct !== null && r.direction !== 'none')
    .sort((a, b) => displayPct(b) - displayPct(a))
    .slice(0, SHOWN_STATS)
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG, 'utf8'))
  const scope = defaultScope((await get('/scopes', {})).scopes)
  const players = []
  for (const entry of config.players) {
    const hit = await findPlayer(scope.key, entry.name)
    const player = await get(`/players/${hit.id}`, { scope: scope.key })
    const view = await get(`/players/${hit.id}/template`, { scope: scope.key })
    if (!view.group) throw new Error(`${player.name}: not ranked in a position group`)
    const rows = view.sections.flatMap((s) => s.rows)
    const team = [...player.teams].sort((a, b) => b.minutes - a.minutes)[0]?.name ?? null
    players.push({
      id: player.id,
      name: player.name,
      team,
      image_url: player.image_url,
      minutes: player.minutes,
      matches: player.matches,
      position: { role: view.template.peer_role, label: view.template.label },
      group: { role: view.group.role, size: view.group.size, min_minutes: view.group.min_minutes },
      stats: pickStats(rows, entry.metrics, player.name).map((r) => ({
        metric: r.metric,
        label: r.label,
        kind: r.kind,
        basis: r.basis,
        direction: r.direction,
        per90: r.per90,
        rate: r.rate,
        rate_scale: r.rate_scale,
        pct: r.pct,
        ranked_among: r.ranked_among,
      })),
    })
    console.log(`✓ ${player.name} (${team ?? 'no team'}, ${view.template.peer_role})`)
  }
  const snapshot = {
    generated_at: new Date().toISOString(),
    provenance: {
      source: scope.source,
      scope: scope.key,
      competition: scope.competition,
      season: scope.season,
    },
    season: {
      matches: scope.coverage.matches,
      ranked_players: scope.peer_groups.reduce((sum, g) => sum + g.size, 0),
      positions: scope.peer_groups.filter((g) => g.size > 0).length,
    },
    players,
  }
  await writeFile(OUT, `${JSON.stringify(snapshot, null, 2)}\n`)
  console.log(`Wrote ${players.length} players to ${OUT}`)
}

main().catch((error) => {
  console.error(`spotlight: ${error.message}`)
  process.exit(1)
})
