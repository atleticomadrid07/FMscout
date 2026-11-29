"""Consistency checks on the metric registry."""

from __future__ import annotations

from scouting.metrics.registry import (
    BY_CODE,
    INGESTED,
    KEEPER_ONLY_KEYS,
    KNOWN_PLAYER_KEYS,
    OUTCOMES,
    REGISTRY,
    VOLUMES,
)


def test_codes_are_unique() -> None:
    assert len(BY_CODE) == len(REGISTRY)


def test_each_source_key_is_used_once_per_source() -> None:
    keys = [(m.source, m.source_key) for m in INGESTED]  # volume metrics share their parent's
    assert len(set(keys)) == len(keys)


def test_fractions_and_only_fractions_use_fraction_policy() -> None:
    for metric in REGISTRY:
        assert metric.is_fraction == (metric.absence_policy == "fraction_zero_attempts"), (
            metric.code
        )
        assert metric.aggregation == ("rate_from_sums" if metric.is_fraction else "sum")


def test_players_keys_were_seen_in_the_spike() -> None:
    """Registry keys must come from real responses, never be invented."""
    for metric in REGISTRY:
        if metric.source == "pitchapi_players":
            assert metric.source_key in KNOWN_PLAYER_KEYS, metric.code


def test_advanced_keys_are_group_dot_field() -> None:
    groups = {"possession_value", "passing", "carrying", "creation", "defending", "goalkeeping"}
    for metric in REGISTRY:
        if metric.source == "pitchapi_advanced":
            group, _, name = metric.source_key.partition(".")
            assert group in groups and name, metric.code


def test_keeper_metrics_use_keeper_only_fields() -> None:
    for metric in REGISTRY:
        if metric.applies_to != "gk":
            continue
        if metric.source == "pitchapi_players":
            assert metric.source_key in KEEPER_ONLY_KEYS, metric.code
        else:
            assert metric.source_key.startswith("goalkeeping."), metric.code


def test_registry_size() -> None:
    assert (len(INGESTED), len(VOLUMES), len(REGISTRY)) == (95, 5, 100)


# --- slice 2e: volume metrics and outcomes ------------------------------------------------------


def test_volume_metrics_mirror_a_success_rate_parent() -> None:
    for volume in VOLUMES:
        assert volume.volume_of is not None
        parent = BY_CODE[volume.volume_of]
        assert parent.is_fraction and not parent.value_is_rate and parent.volume_of is None
        assert (volume.source, volume.source_key, volume.applies_to) == (
            parent.source, parent.source_key, parent.applies_to,
        )  # fmt: skip
        assert volume.kind == "count" and volume.per90_allowed and volume.min_attempts is None
        assert volume.direction == "higher" and not volume.outcome
    assert {v.volume_of for v in VOLUMES} == {
        "passes_completed", "crosses_completed", "dribbles_completed",
        "long_balls_completed", "aerials_won",
    }  # fmt: skip


def test_registry_order_keeps_ingested_metrics_first() -> None:
    """Metric IDs are assigned in registry order on a new database: the 95 ingested
    metrics keep the IDs they had before the volume metrics were added."""
    assert REGISTRY[: len(INGESTED)] == INGESTED


def test_outcomes_are_known_metrics() -> None:
    assert set(BY_CODE) >= OUTCOMES
    assert {m.code for m in REGISTRY if m.outcome} == OUTCOMES
    assert not any(BY_CODE[code].is_model_output for code in OUTCOMES)


def test_passing_minimum_lowered_for_strikers() -> None:
    assert BY_CODE["passes_completed"].min_attempts == 100  # decision E


def test_denominator_key_only_for_advanced_fractions() -> None:
    for metric in REGISTRY:
        if metric.denominator_key is not None:
            assert metric.source == "pitchapi_advanced" and metric.is_fraction, metric.code
        elif metric.source == "pitchapi_advanced":
            assert not metric.is_fraction, f"{metric.code}: advanced fraction needs a denominator"


def test_rates_are_weighted_fractions_and_not_per_90() -> None:
    rates = [m for m in REGISTRY if m.value_is_rate]
    assert {m.code for m in rates} == {
        "distribution_accuracy",
        "launch_pct",
        "claim_rate",
        "avg_pass_length",
    }
    for metric in rates:
        assert metric.is_fraction and metric.denominator_key is not None, metric.code
        assert not metric.per90_allowed, metric.code


def test_model_outputs_are_flagged() -> None:
    models = {m.code for m in REGISTRY if m.is_model_output}
    assert {"xg", "npxg", "xa", "xgot", "xt"} <= models
    assert not {"goals", "shots", "tackles"} & models


def test_chances_created_is_never_double_counted() -> None:
    """The advanced chances_created equals key_passes (spike, 277/277), so it isn't registered.
    The /players chances_created is kept as an alternative definition, labeled as such."""
    keys = {m.source_key for m in REGISTRY}
    assert "passing.key_passes" in keys
    assert "creation.chances_created" not in keys
    assert "Never add it to key_passes" in BY_CODE["chances_created"].description


def test_every_fraction_has_a_minimum_and_nothing_else_does() -> None:
    from scouting.metrics.registry import MIN_ATTEMPTS, NO_DIRECTION

    fractions = {m.code for m in REGISTRY if m.is_fraction}
    assert set(MIN_ATTEMPTS) == fractions
    assert all(MIN_ATTEMPTS[code] > 0 for code in fractions)
    assert {m.code for m in REGISTRY} >= NO_DIRECTION


def test_direction_follows_higher_is_better_unless_a_style_metric() -> None:
    by_code = {m.code: m for m in REGISTRY}
    assert by_code["npxg"].direction == "higher"
    assert by_code["dispossessed"].direction == "lower"
    assert {m.code for m in REGISTRY if m.direction == "none"} == {
        "launch_pct", "avg_pass_length", "corners",
    }  # fmt: skip


def test_every_metric_has_exactly_one_display_category() -> None:
    from scouting.metrics.registry import CATEGORIES, CATEGORY_OF, REGISTRY

    listed = [code for codes in CATEGORIES.values() for code in codes]
    assert len(listed) == len(set(listed))  # no metric in two categories
    assert set(listed) == {m.code for m in REGISTRY}
    assert all(CATEGORY_OF[m.code] in CATEGORIES for m in REGISTRY)


def test_display_order_follows_the_categories() -> None:
    from scouting.metrics.registry import CATEGORIES, CATEGORY_OF, DISPLAY_ORDER

    ordered = sorted(DISPLAY_ORDER, key=DISPLAY_ORDER.__getitem__)
    assert sorted(DISPLAY_ORDER.values()) == list(range(len(DISPLAY_ORDER)))
    assert list(dict.fromkeys(CATEGORY_OF[c] for c in ordered)) == list(CATEGORIES)
    assert ordered[:3] == ["goals", "shots", "shots_on_target"]
