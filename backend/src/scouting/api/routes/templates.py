"""Position templates (built-in for now; custom ones come with the comparison screen)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query

from scouting.api.errors import ERROR_RESPONSES, not_found
from scouting.api.mapping import check_role
from scouting.api.schemas import (
    TemplateCheckOut,
    TemplateFindingOut,
    TemplateOut,
    TemplateSectionOut,
    TemplatesOut,
)
from scouting.domain.positions import PEER_ROLES
from scouting.metrics.templates import (
    Template,
    TemplateSection,
    builtin_templates,
    check_template,
)

router = APIRouter(tags=["templates"], responses=ERROR_RESPONSES)


def template_out(t: Template) -> TemplateOut:
    return TemplateOut(
        id=t.id,
        peer_role=t.peer_role,
        label=t.label,
        builtin=t.builtin,
        size=len(t.codes),
        sections=[TemplateSectionOut(name=s.name, metrics=list(s.metrics)) for s in t.sections],
    )


@router.get("/templates")
def list_templates() -> TemplatesOut:
    """One built-in template per peer role, in peer-role order."""
    templates = builtin_templates()
    return TemplatesOut(
        templates=[template_out(templates[r]) for r in PEER_ROLES if r in templates]
    )


# Before /templates/{template_id}: routes match in order, so "check" would be read as an id.
@router.get("/templates/check")
def check_metrics(
    role: Annotated[str, Query(description="The peer role the metrics are for, e.g. W")],
    metrics: Annotated[str, Query(description="Comma-separated metric codes")],
) -> TemplateCheckOut:
    """What to warn about if these metrics were a custom template for the position: outcome
    stats, near-duplicate pairs, an unusual size. Problems with the metrics themselves
    (unknown, duplicate, wrong position) are findings with severity `error`, not HTTP errors."""
    # Not mapping.metric_codes: it drops duplicates and 404s on unknown codes, and here both
    # are findings to report.
    codes = tuple(c.strip() for c in metrics.split(",") if c.strip())
    candidate = Template(
        id="custom",
        peer_role=check_role(role),
        label="Custom",
        sections=(TemplateSection("Metrics", codes),),
        builtin=False,
    )
    return TemplateCheckOut(
        findings=[
            TemplateFindingOut(severity=f.severity, rule=f.rule, message=f.message, metric=f.code)
            for f in check_template(candidate)
        ]
    )


@router.get("/templates/{template_id}")
def get_template(template_id: str) -> TemplateOut:
    """By id, e.g. `builtin:ST`."""
    template = next((t for t in builtin_templates().values() if t.id == template_id), None)
    if template is None:
        raise not_found("UNKNOWN_TEMPLATE", f"no template {template_id!r}; see /api/v1/templates")
    return template_out(template)
