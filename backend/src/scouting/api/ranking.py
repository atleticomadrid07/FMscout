"""Percentiles at a non-default minimum minutes, and ranking a player from outside a group
(slices 3d and 4c-3; D-020, D-023). Same eligibility rules and midpoint formula as the
stored percentiles, computed per request with metrics.percentiles.live_group; nothing is written."""

from __future__ import annotations

from dataclasses import dataclass, replace

from sqlalchemy.orm import Session

from scouting.db.queries import GroupInfo, PlayerSeason, ScopeSummary, SeasonStatLine
from scouting.metrics.percentiles import MIN_MINUTES_FLOOR, LiveGroup, eligible_value, live_group
from scouting.metrics.templates import stat_reason


def custom_threshold(scope: ScopeSummary, min_minutes: int | None) -> int | None:
    """The threshold to compute on the fly, or None to use the stored percentiles (no
    `min_minutes` given, or the stored one)."""
    if min_minutes is None or min_minutes == scope.min_minutes:
        return None
    return min_minutes


def line_value(line: SeasonStatLine, min_minutes: int) -> float | None:
    """His eligible value on a metric at a threshold (None: not eligible)."""
    return eligible_value(
        is_fraction=line.kind == "fraction",
        rate=line.rate,
        per90=line.per90,
        denominator=line.denominator,
        minutes=line.minutes,
        min_attempts=line.min_attempts,
        min_minutes=min_minutes,
    )


def season_at(
    session: Session, scope: ScopeSummary, season: PlayerSeason, min_minutes: int
) -> PlayerSeason:
    """His season with group and percentiles recomputed at `min_minutes` (own peer role)."""
    assert scope.scope_id is not None
    unranked = [replace(line, pct=None, ranked_among=None) for line in season.stats]
    if season.peer_role is None or season.minutes < min_minutes:
        return replace(season, group=None, group_min_minutes=min_minutes, stats=unranked)
    group = live_group(
        session, scope.scope_id, season.peer_role, min_minutes, [line.code for line in season.stats]
    )
    stats = []
    for line in season.stats:
        value = line_value(line, min_minutes)
        ranked = group.rank(line.code, value) if value is not None else None
        stats.append(
            replace(
                line,
                pct=None if ranked is None else ranked[0],
                ranked_among=None if ranked is None else ranked[1],
            )
        )
    return replace(
        season,
        group=GroupInfo(season.peer_role, group.size, min_minutes),
        group_min_minutes=min_minutes,
        stats=stats,
    )


@dataclass(frozen=True, slots=True)
class Ranked:
    pct: float | None
    ranked_among: int | None
    reason: str | None  # why pct is None


def rank_in(line: SeasonStatLine | None, group: LiveGroup, *, member: bool) -> Ranked:
    """One metric of one player against a group. A member needs the group's eligibility; a
    player from outside is ranked against the members only (never added: user, D-020 B),
    needing the metric's minimum attempts on rates and, on per-90s, MIN_MINUTES_FLOOR (or
    the group's own threshold if that's lower: never more than the members need)."""
    if line is None:
        return Ranked(None, None, "no data")
    threshold = group.min_minutes if member else min(group.min_minutes, MIN_MINUTES_FLOOR)
    value = line_value(line, threshold)
    if value is None:
        reason = stat_reason(
            is_fraction=line.kind == "fraction",
            min_attempts=line.min_attempts,
            attempts=line.denominator,
            minutes=line.minutes,
            group_min_minutes=threshold,
        )
        return Ranked(None, None, reason)
    ranked = group.rank(line.code, value)
    if ranked is None:
        return Ranked(None, None, f"nobody in the {group.peer_role} group ranks on it")
    return Ranked(ranked[0], ranked[1], None)


def ranked_season(
    session: Session,
    scope: ScopeSummary,
    season: PlayerSeason,
    *,
    min_minutes: int | None,
    against: str | None,
) -> tuple[PlayerSeason, bool]:
    """His season as /stats and /template rank it, and whether he's outside the group: in his
    own group by default, or against the members of `against`'s (as /compare does)."""
    threshold = custom_threshold(scope, min_minutes)
    assert scope.min_minutes is not None
    level = scope.min_minutes if threshold is None else threshold
    if against is not None and not (season.peer_role == against and season.minutes >= level):
        return _season_from_outside(session, scope, season, against, level), True
    if threshold is not None:
        season = season_at(session, scope, season, threshold)
    return season, False


def _season_from_outside(
    session: Session, scope: ScopeSummary, season: PlayerSeason, role: str, min_minutes: int
) -> PlayerSeason:
    """A group nobody reaches has size 0, and every line then says nobody ranks on it."""
    assert scope.scope_id is not None
    codes = [line.code for line in season.stats]
    group = live_group(session, scope.scope_id, role, min_minutes, codes)
    stats = []
    for line in season.stats:
        ranked = rank_in(line, group, member=False)
        stats.append(
            replace(line, pct=ranked.pct, ranked_among=ranked.ranked_among, reason=ranked.reason)
        )
    return replace(
        season,
        group=GroupInfo(role, group.size, min_minutes),
        group_min_minutes=min_minutes,
        stats=stats,
    )
