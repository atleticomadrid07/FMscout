/** The 6-or-8 explanation for a central midfielder (D-018), in words. */
import type { Schemas } from '../api/client'

type Block = Schemas['SixOrEightOut']

const LABEL = { DM: 'a 6 (DM)', CM: 'an 8 (CM)' } as const

function metres(value: number): string {
  return `${value.toFixed(1)} m`
}

/** One sentence for the label, one with the measurement behind it (null when there is none). */
export function sixOrEightText(block: Block): { headline: string; detail: string | null } {
  const label = LABEL[block.group]
  if (block.method === 'formation') {
    return {
      headline: `Grouped as ${label} by formation`,
      detail: `Fewer than ${block.min_starts} central-midfield starts with heatmap data, so his usual slot in the formation decides.`,
    }
  }
  if (block.method === 'partner') {
    const gap = block.partner_gap_m === null ? '' : ` by ${metres(block.partner_gap_m)}`
    return {
      headline: `Grouped as ${label}: his midfield partner plays deeper`,
      detail: `${block.depth_m === null ? 'His depth' : `${metres(block.depth_m)} in front of his centre-backs`} would make him a 6 (under ${metres(block.cut_m)}), but his deepest midfield partner plays deeper${gap} over ${block.partner_starts} starts (rule: at least ${metres(block.partner_gap_rule_m)}).`,
    }
  }
  const depth = block.depth_m === null ? 'unknown' : metres(block.depth_m)
  return {
    headline: `Grouped as ${label} by depth`,
    detail: `${depth} in front of his centre-backs on average over ${block.depth_starts} central-midfield starts (6s below ${metres(block.cut_m)}, 8s at or above).`,
  }
}
