"""Players: search, the player card, the stat table and per-match values (slice 3b)."""

from __future__ import annotations

from typing import Annotated, Literal, cast

from fastapi import APIRouter, Query, Request

from scouting.api.deps import SessionDep, aggregated_scope, player_in_scope, search_index
from scouting.api.errors import SCOPED_ERROR_RESPONSES, ApiError
from scouting.api.mapping import (
    check_role,
    empty_line_out,
    find_template,
    group_out,
    metric_codes,
    provenance,
    rate_scale,
    stat_line_out,
)
from scouting.api.ranking import custom_threshold, ranked_season
from scouting.api.schemas import (
    MatchValueOut,
    PlayerCoverageOut,
    PlayerMatchesOut,
    PlayerOut,
    PlayerRefOut,
    PlayerTemplateOut,
    RatingOut,
    RoleStartsOut,
    SearchHitOut,
    SearchOut,
    SixOrEightOut,
    StatsOut,
    TeamMinutesOut,
    TemplateRefOut,
    TemplateSectionViewOut,
)
from scouting.db.queries import PlayerSeason, player_extras, player_matches
from scouting.metrics import depth as depth_rules
from scouting.metrics.percentiles import MIN_MINUTES_FLOOR
from scouting.metrics.registry import BY_CODE
from scouting.metrics.templates import apply_template, missing_reason

router = APIRouter(prefix="/players", tags=["players"], responses=SCOPED_ERROR_RESPONSES)

ScopeKey = Annotated[str, Query(description="A scope key from /scopes, e.g. l_4WFCIZ.2025-2026")]
MinMinutes = Annotated[
    int | None,
    Query(
        ge=MIN_MINUTES_FLOOR,
        description="Rank in a peer group of players with at least this many minutes, "
        "computed on the fly (`stored: false`); default: the stored threshold",
    ),
]

Against = Annotated[
    str | None,
    Query(
        description="Rank him against this role's group without adding him to it "
        "(`outside_group: true`); default: his own group",
    ),
]


# --- mapping (shared helpers in api/mapping.py) ---------------------------------------------


def _role_source(value: str | None) -> Literal["starts", "listed"] | None:
    return cast("Literal['starts', 'listed']", value) if value in ("starts", "listed") else None


def _six_or_eight(season: PlayerSeason) -> SixOrEightOut | None:
    """How a central mid was put with the 6s or the 8s (D-017, D-018); None for other roles."""
    if season.peer_method not in ("depth", "partner", "formation"):
        return None
    if season.peer_role not in depth_rules.CENTRAL_MID_ROLES:
        return None
    m = depth_rules.PITCH_LENGTH_M
    return SixOrEightOut(
        group=cast("depth_rules.Label", season.peer_role),
        method=cast("depth_rules.Method", season.peer_method),
        depth_m=None if season.depth is None else round(season.depth * m, 2),
        depth_starts=season.depth_starts or 0,
        partner_gap_m=None if season.partner_gap is None else round(season.partner_gap * m, 2),
        partner_starts=season.partner_starts or 0,
        borderline=season.depth is not None and depth_rules.is_borderline(season.depth),
        cut_m=depth_rules.DEPTH_CUT_M,
        partner_gap_rule_m=depth_rules.PARTNER_GAP_M,
        min_starts=depth_rules.MIN_DEPTH_STARTS,
    )


def _match_rate(value: float | None, attempts: float | None) -> float | None:
    """value / attempts: a success rate (0-1), or an averaged rate stored as rate x weight."""
    if value is None or not attempts:
        return None
    return value / attempts


# --- routes ----------------------------------------------------------------------------------


@router.get("/search")
def search_players(
    request: Request,
    session: SessionDep,
    scope: ScopeKey,
    q: Annotated[str, Query(min_length=2, max_length=100, description="A name, or part of one")],
    team: Annotated[str | None, Query(description="Part of the team's name")] = None,
    role: Annotated[str | None, Query(description="A peer role: GK CB FB DM CM AM W ST")] = None,
    min_minutes: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=50)] = 10,
) -> SearchOut:
    """Accent-free fuzzy name search within one season (exact name first)."""
    if role is not None:
        check_role(role)
    summary = aggregated_scope(session, scope)
    hits = search_index(request, session, summary).search(
        q, team=team, role=role, min_minutes=min_minutes, limit=limit
    )
    return SearchOut(
        query=q,
        scope=summary.key,
        results=[
            SearchHitOut(
                id=h.entry.external_id,
                name=h.entry.name,
                short_name=h.entry.short_name,
                team=h.entry.team,
                peer_role=h.entry.peer_role,
                minutes=h.entry.minutes,
                score=round(h.score, 1),
                exact=h.exact,
            )
            for h in hits
        ],
    )


@router.get("/{player_id}")
def get_player(player_id: str, session: SessionDep, scope: ScopeKey) -> PlayerOut:
    """The player card: who, where, how much, which group, and what data is missing."""
    summary = aggregated_scope(session, scope)
    internal_id, season = player_in_scope(session, summary, player_id)
    extras = player_extras(session, summary.season_id, internal_id)
    return PlayerOut(
        id=season.external_id,
        name=season.name,
        short_name=extras.short_name,
        country_code=extras.country_code,
        image_url=extras.image_url,
        provenance=provenance(summary),
        minutes=season.minutes,
        matches=season.matches,
        starts=season.starts,
        teams=[TeamMinutesOut(name=t, minutes=m, matches=n) for t, m, n in season.teams],
        primary_role=season.primary_role,
        role_source=_role_source(season.role_source),
        starts_by_role=[RoleStartsOut(role=r, minutes=m, starts=n) for r, m, n in season.roles],
        peer_role=season.peer_role,
        six_or_eight=_six_or_eight(season),
        rating=RatingOut(average=season.avg_rating, rated_matches=season.rated_matches),
        group=group_out(season.group),
        not_ranked_reason=None if season.group is not None else missing_reason(None, season),
        coverage=PlayerCoverageOut(
            matches=season.matches,
            without_advanced=extras.matches_without_advanced,
            without_heatmap=extras.matches_without_heatmap,
        ),
    )


@router.get("/{player_id}/stats")
def get_player_stats(
    player_id: str,
    session: SessionDep,
    scope: ScopeKey,
    metrics: Annotated[str | None, Query(description="Comma-separated metric codes")] = None,
    min_minutes: MinMinutes = None,
    against: Against = None,
) -> StatsOut:
    """The full stat table (or the chosen metrics, in the order given)."""
    codes = metric_codes(metrics)
    if against is not None:
        check_role(against)
    summary = aggregated_scope(session, scope)
    _, season = player_in_scope(session, summary, player_id)
    season, outside = ranked_season(
        session, summary, season, min_minutes=min_minutes, against=against
    )
    stored = custom_threshold(summary, min_minutes) is None
    lines = {line.code: line for line in season.stats}
    order = codes if codes is not None else [line.code for line in season.stats]
    return StatsOut(
        player=PlayerRefOut(id=season.external_id, name=season.name),
        provenance=provenance(summary),
        minutes=season.minutes,
        group=group_out(season.group, stored=stored),
        outside_group=outside,
        stats=[stat_line_out(lines[c], season) for c in order if c in lines],
        missing=[c for c in order if c not in lines],
    )


@router.get("/{player_id}/matches")
def get_player_matches(
    player_id: str,
    session: SessionDep,
    scope: ScopeKey,
    metric: Annotated[str, Query(description="One metric code")],
) -> PlayerMatchesOut:
    """Every appearance, oldest first, with one metric's stored value (null = no data)."""
    definition = BY_CODE.get(metric)
    if definition is None:
        raise ApiError(404, "UNKNOWN_METRIC", f"unknown metric {metric!r}")
    stored = definition.volume_of or metric
    summary = aggregated_scope(session, scope)
    internal_id, season = player_in_scope(session, summary, player_id)
    rows = player_matches(session, summary.season_id, internal_id, stored)
    fraction, averaged = BY_CODE[stored].is_fraction, BY_CODE[stored].value_is_rate
    return PlayerMatchesOut(
        player=PlayerRefOut(id=season.external_id, name=season.name),
        provenance=provenance(summary),
        metric=metric,
        stored_metric=stored,
        basis="rate" if definition.is_fraction else "per90",
        rate_scale=rate_scale(BY_CODE[stored]),
        matches=[
            MatchValueOut(
                match_id=r.match_id,
                date=r.match_date,
                team=r.team,
                opponent=r.opponent,
                venue="home" if r.home else "away",
                goals_for=r.goals_for,
                goals_against=r.goals_against,
                minutes=r.minutes,
                started=r.started,
                value=None if averaged else r.value,
                attempts=r.denominator if fraction else None,
                rate=_match_rate(r.value, r.denominator) if fraction else None,
            )
            for r in rows
        ],
    )


@router.get("/{player_id}/template")
def get_player_template(
    player_id: str,
    session: SessionDep,
    scope: ScopeKey,
    template: Annotated[
        str | None,
        Query(description="A template id (builtin:ST) or a peer role (ST); default: his own"),
    ] = None,
    min_minutes: MinMinutes = None,
    against: Against = None,
) -> PlayerTemplateOut:
    """Radar data: the player's season through a position template, in its sections. A
    template for another position (`same_group: false`) is still ranked in his own group,
    unless `against=` names another."""
    if against is not None:
        check_role(against)
    summary = aggregated_scope(session, scope)
    _, season = player_in_scope(session, summary, player_id)
    if template is not None:
        chosen = find_template(template)
    elif season.peer_role is not None:
        chosen = find_template(season.peer_role)
    else:
        raise ApiError(
            400,
            "TEMPLATE_REQUIRED",
            f"{season.external_id} has no peer role (no starts); pass template=, e.g. builtin:ST",
        )
    season, outside = ranked_season(
        session, summary, season, min_minutes=min_minutes, against=against
    )
    stored = custom_threshold(summary, min_minutes) is None
    view = apply_template(season, chosen)
    return PlayerTemplateOut(
        player=PlayerRefOut(id=season.external_id, name=season.name),
        provenance=provenance(summary),
        minutes=season.minutes,
        group=group_out(view.group, stored=stored),
        outside_group=outside,
        template=TemplateRefOut(
            id=chosen.id,
            label=chosen.label,
            peer_role=chosen.peer_role,
            same_group=view.same_group,
        ),
        sections=[
            TemplateSectionViewOut(
                name=name,
                rows=[
                    stat_line_out(row.line, season)
                    if row.line is not None
                    else empty_line_out(row.code, season)
                    for row in rows
                ],
            )
            for name, rows in view.sections
        ],
    )
