// Saved veteran filters. Each filter is a set of minimums that must all be met; a veteran
// that passes at least one active filter is strong enough to keep, so it is hidden and the
// list shows only the weaker veterans left to consider for transfer. Filters are independent
// "keep" rules (e.g. one per running style): passing any one of them is enough.

import { BLUE_SPARKS, type BlueSpark, type ParentVeteran, PINK_SPARKS, type PinkSpark, type Veteran } from './model.ts'

/** Whether spark stars are added up over the veteran and its parents, or taken from the veteran alone. */
export type FilterScope = 'total' | 'veteran'

export type SparkCondition =
  | { kind: 'blue'; scope: FilterScope; spark: BlueSpark; stars: number }
  | { kind: 'pink'; scope: FilterScope; spark: PinkSpark; stars: number }
  | { kind: 'skill'; scope: FilterScope; skillId: number; stars: number }
  /** G1 race spark, keyed by race name like WhiteSpark. */
  | { kind: 'race'; scope: FilterScope; race: string; stars: number }
  | { kind: 'scenario'; scope: FilterScope; scenarioId: number; stars: number }

export interface AffinityCondition {
  kind: 'affinity'
  /** Minimum score. */
  value: number
  /** Off: only the trainee-independent G1 bonus. On: the best score over the target trainees. */
  includeTargets: boolean
}

export type FilterCondition = AffinityCondition | SparkCondition

export interface VeteranFilter {
  id: string
  name: string
  active: boolean
  conditions: FilterCondition[]
}

/** Highest possible stars of one spark: three umamusume with 3★ each, or the veteran alone. */
export const MAX_STARS: Record<FilterScope, number> = { total: 9, veteran: 3 }

/** Stars of the condition's spark, summed over the umamusume in its scope (0 when absent). */
export function sparkStars(v: Veteran, c: SparkCondition): number {
  const umas: (ParentVeteran | null)[] = c.scope === 'veteran' ? [v] : [v, ...v.parents]
  return umas.reduce((sum, p) => sum + (p ? starsOn(p, c) : 0), 0)
}

function starsOn(p: ParentVeteran, c: SparkCondition): number {
  switch (c.kind) {
    case 'blue':
      return p.blue.type === c.spark ? p.blue.stars : 0
    case 'pink':
      return p.pink.type === c.spark ? p.pink.stars : 0
    case 'skill':
      return p.white.find((w) => w.kind === 'skill' && w.skillId === c.skillId)?.stars ?? 0
    case 'race':
      return p.white.find((w) => w.kind === 'race' && w.race === c.race)?.stars ?? 0
    case 'scenario':
      return p.white.find((w) => w.kind === 'scenario' && w.scenarioId === c.scenarioId)?.stars ?? 0
  }
}

export interface FilterContext {
  /** The veteran's affinity score, as the list shows it. */
  affinity(v: Veteran, includeTargets: boolean): number
}

export function passesFilter(f: VeteranFilter, v: Veteran, ctx: FilterContext): boolean {
  return f.conditions.every((c) =>
    c.kind === 'affinity'
      ? ctx.affinity(v, c.includeTargets) >= c.value
      : sparkStars(v, c) >= c.stars,
  )
}

/** Hidden when the veteran passes at least one active filter (conditions within a filter are ANDed). */
export function isHidden(v: Veteran, filters: VeteranFilter[], ctx: FilterContext): boolean {
  return filters.some((f) => f.active && passesFilter(f, v, ctx))
}

const STORAGE_KEY = 'umagluer.filters'

export function loadFilters(): VeteranFilter[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.flatMap((f) => normalizeFilter(f) ?? []) : []
  } catch {
    return []
  }
}

/** Returns false when the browser refuses storage. */
export function saveFilters(filters: VeteranFilter[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filters))
    return true
  } catch {
    return false
  }
}

// Stored data may be hand-edited or from a future version; drop what can't be understood.

const BLUE_VALUES = new Set<string>(BLUE_SPARKS.map((s) => s.value))
const PINK_VALUES = new Set<string>(PINK_SPARKS.map((s) => s.value))

function normalizeFilter(raw: unknown): VeteranFilter | null {
  if (!raw || typeof raw !== 'object') return null
  const f = raw as Partial<VeteranFilter>
  if (typeof f.id !== 'string' || typeof f.name !== 'string' || !Array.isArray(f.conditions)) return null
  const conditions = f.conditions.flatMap((c) => normalizeCondition(c) ?? [])
  if (!conditions.length) return null
  return { id: f.id, name: f.name, active: f.active !== false, conditions }
}

function normalizeCondition(raw: unknown): FilterCondition | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  if (c.kind === 'affinity') {
    return typeof c.value === 'number' && Number.isFinite(c.value)
      ? { kind: 'affinity', value: c.value, includeTargets: c.includeTargets === true }
      : null
  }
  const scope: FilterScope = c.scope === 'veteran' ? 'veteran' : 'total'
  const stars = c.stars
  if (typeof stars !== 'number' || !Number.isInteger(stars)) return null
  switch (c.kind) {
    case 'blue':
      return typeof c.spark === 'string' && BLUE_VALUES.has(c.spark)
        ? { kind: 'blue', scope, spark: c.spark as BlueSpark, stars }
        : null
    case 'pink':
      return typeof c.spark === 'string' && PINK_VALUES.has(c.spark)
        ? { kind: 'pink', scope, spark: c.spark as PinkSpark, stars }
        : null
    case 'skill':
      return Number.isInteger(c.skillId) ? { kind: 'skill', scope, skillId: c.skillId as number, stars } : null
    case 'race':
      return typeof c.race === 'string' ? { kind: 'race', scope, race: c.race, stars } : null
    case 'scenario':
      return Number.isInteger(c.scenarioId)
        ? { kind: 'scenario', scope, scenarioId: c.scenarioId as number, stars }
        : null
    default:
      return null
  }
}
