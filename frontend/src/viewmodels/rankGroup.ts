/** Which template a profile shows and whose group the player is ranked against (slice 4c-3).
 * Choosing a position's template also ranks him against that position (user, D-023); the
 * "Ranked against" menu overrides it. URL: `tpl=builtin:W`, `against=ST`. Pure functions. */
import type { Schemas } from '../api/client'

type Player = Pick<Schemas['PlayerOut'], 'peer_role' | 'primary_role'>
type Template = Schemas['TemplateOut']

/** The templates (so also the positions) that make sense for him. Keepers and outfield
 * players share few stats, so they never mix; without any position, all are offered. */
export function templatesFor(player: Player, templates: readonly Template[]): Template[] {
  const role = player.peer_role ?? player.primary_role
  if (role === null) return [...templates]
  return templates.filter((t) => (t.peer_role === 'GK') === (role === 'GK'))
}

/** `tpl` (an id or, as in the API, a bare role) if it's one of his, else his own position's. */
export function chosenTemplate(
  player: Player,
  templates: readonly Template[],
  tpl: string | null,
): Template | undefined {
  const his = templatesFor(player, templates)
  return (
    his.find((t) => t.id === tpl || t.peer_role === tpl) ??
    his.find((t) => t.peer_role === player.peer_role)
  )
}

/** The position he's ranked against: `against` if it's a valid one, else the template's. */
export function rankedRole(
  player: Player,
  templates: readonly Template[],
  tpl: string | null,
  against: string | null,
): string | null {
  const asked = templatesFor(player, templates).find((t) => t.peer_role === against)
  return (asked ?? chosenTemplate(player, templates, tpl))?.peer_role ?? player.peer_role
}
