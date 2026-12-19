import { describe, expect, it } from 'vitest'

import type { Schemas } from '../api/client'
import { chosenTemplate, rankedRole, templatesFor } from './rankGroup'

const TEMPLATES: Schemas['TemplateOut'][] = ['GK', 'W', 'ST'].map((role) => ({
  id: `builtin:${role}`,
  peer_role: role,
  label: role,
  builtin: true,
  size: 0,
  sections: [],
}))
const STRIKER = { peer_role: 'ST', primary_role: 'ST' }
const KEEPER = { peer_role: 'GK', primary_role: 'GK' }
const NO_ROLE = { peer_role: null, primary_role: null }

describe('templatesFor', () => {
  it.each([
    ['an outfield player: no keeper template', STRIKER, ['W', 'ST']],
    ['a keeper: only his own', KEEPER, ['GK']],
    ['no position known: all', NO_ROLE, ['GK', 'W', 'ST']],
  ])('%s', (_, player, roles) => {
    expect(templatesFor(player, TEMPLATES).map((t) => t.peer_role)).toEqual(roles)
  })
})

describe('the template and the group', () => {
  it.each([
    // player, tpl, against → template, ranked against
    ['his own by default', STRIKER, null, null, 'ST', 'ST'],
    ['a template brings its group', STRIKER, 'builtin:W', null, 'W', 'W'],
    ['a bare role works as tpl', STRIKER, 'W', null, 'W', 'W'],
    ['winger stats, ranked against strikers', STRIKER, 'builtin:W', 'ST', 'W', 'ST'],
    ['striker stats, ranked against wingers', STRIKER, null, 'W', 'ST', 'W'],
    ['keepers are ignored for a striker', STRIKER, 'builtin:GK', 'GK', 'ST', 'ST'],
    ['outfield is ignored for a keeper', KEEPER, 'builtin:W', 'W', 'GK', 'GK'],
    ['unknown values are ignored', STRIKER, 'nope', 'LW', 'ST', 'ST'],
    ['no position: nothing until he picks', NO_ROLE, null, null, undefined, null],
    ['no position: the template ranks him', NO_ROLE, 'builtin:W', null, 'W', 'W'],
  ])('%s', (_, player, tpl, against, template, role) => {
    expect(chosenTemplate(player, TEMPLATES, tpl)?.peer_role).toBe(template)
    expect(rankedRole(player, TEMPLATES, tpl, against)).toBe(role)
  })
})
