// Veteran umamusume records created in the app and kept in browser storage.

export type Stars = 1 | 2 | 3

export const BLUE_SPARKS = [
  { value: 'speed', label: 'Speed' },
  { value: 'stamina', label: 'Stamina' },
  { value: 'power', label: 'Power' },
  { value: 'guts', label: 'Guts' },
  { value: 'wit', label: 'Wit' },
] as const

export const PINK_SPARKS = [
  { value: 'turf', label: 'Turf' },
  { value: 'dirt', label: 'Dirt' },
  { value: 'sprint', label: 'Sprint' },
  { value: 'mile', label: 'Mile' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
  { value: 'front', label: 'Front' },
  { value: 'pace', label: 'Pace' },
  { value: 'late', label: 'Late' },
  { value: 'end', label: 'End' },
] as const

export type BlueSpark = (typeof BLUE_SPARKS)[number]['value']
export type PinkSpark = (typeof PINK_SPARKS)[number]['value']

export interface TypedSpark<T extends string> {
  type: T
  stars: Stars
}

export type WhiteSpark =
  | { kind: 'skill'; skillId: number; stars: Stars }
  /** G1 race, keyed by name (variants of one race share it). */
  | { kind: 'race'; race: string; stars: Stars }
  /** Scenario spark, keyed by the game's factor group id (e.g. 30001 = URA Finale). */
  | { kind: 'scenario'; scenarioId: number; stars: Stars }

/**
 * One umamusume's sparks: the green spark is the trainee's unique skill, so only its stars
 * are stored. Each white spark appears at most once per umamusume, but the veteran and its
 * parents can each carry the same one. When the veteran is used for breeding, its own white
 * sparks are the main-parent sparks and its parents' are grandparent sparks.
 */
export interface ParentVeteran {
  traineeId: number
  greenStars: Stars
  blue: TypedSpark<BlueSpark>
  pink: TypedSpark<PinkSpark>
  white: WhiteSpark[]
  /**
   * G1 races this umamusume won (keyed by name, like race sparks). Unrelated to race
   * sparks: shared wins between a parent and grandparent raise affinity.
   */
  g1Wins: string[]
}

/** The veteran and both parents are always different characters. */
export interface Veteran extends ParentVeteran {
  id: string
  createdAt: string
  parents: [ParentVeteran | null, ParentVeteran | null]
  /** Identifies a veteran imported from a game export, so importing it again updates it. */
  importKey?: string
  /** When the game says the veteran was acquired (ISO date); only imported veterans have it. */
  acquiredAt?: string
  /** Kept for Team Trials: shown greyed out and can't be deleted until the flag is removed. */
  ttTeam?: boolean
  /**
   * Where the veteran sits in the list (epoch ms, may be fractional; larger is newer). Set for
   * manually added veterans and for any veteran moved by hand; overrides the acquired date.
   */
  sortKey?: number
}

/** The veteran's place in the list: its sort key, else the game's date for imports, else when it was added here. */
export function sortTime(v: Veteran): number {
  return v.sortKey ?? (Date.parse(v.acquiredAt ?? v.createdAt) || 0)
}

/**
 * Newest first, like the game's veteran list sorted by "Date acquired, descending". The sort is
 * stable, so veterans with the same time keep their saved order.
 */
export function sortByAcquired(veterans: Veteran[]): Veteran[] {
  return [...veterans].sort((a, b) => sortTime(b) - sortTime(a))
}

/**
 * A sort key that puts a new veteran right below `aboveId` in `sorted` (newest first), or on
 * top of the whole list when `aboveId` is null or gone. The top stays a minute above the current
 * newest (imported dates are read as UTC and can be hours ahead of the clock), leaving room for
 * a batch to step down 1 ms at a time below it.
 */
export function sortKeyBelow(sorted: Veteran[], aboveId: string | null): number {
  const i = aboveId === null ? -1 : sorted.findIndex((v) => v.id === aboveId)
  if (i < 0) return Math.max(Date.now(), sorted.length ? sortTime(sorted[0]) + 60_000 : 0)
  const above = sortTime(sorted[i])
  const next = sorted[i + 1]
  if (!next) return above - 1
  const below = sortTime(next)
  // Step down 1 ms when there's room, so a long batch doesn't halve the gap each time.
  return above - 1 > below ? above - 1 : (above + below) / 2
}

export function whiteSparkKey(s: WhiteSpark): string {
  switch (s.kind) {
    case 'skill':
      return `skill:${s.skillId}`
    case 'race':
      return `race:${s.race}`
    case 'scenario':
      return `scenario:${s.scenarioId}`
  }
}

export const blueLabel = (v: BlueSpark) => BLUE_SPARKS.find((s) => s.value === v)?.label ?? v
export const pinkLabel = (v: PinkSpark) => PINK_SPARKS.find((s) => s.value === v)?.label ?? v

const STORAGE_KEY = 'umagluer.veterans'

export function loadVeterans(): Veteran[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? sortByAcquired((parsed as Veteran[]).map(normalizeVeteran)) : []
  } catch {
    return []
  }
}

/**
 * Upgrades records saved by older versions: parents had no white sparks, skill sparks
 * carried a `mainParent` flag that is now implied by which umamusume holds the spark, and
 * there were no G1 wins.
 */
function normalizeVeteran(v: Veteran): Veteran {
  return {
    ...normalizeParent(v),
    id: v.id,
    createdAt: v.createdAt,
    ...(typeof v.importKey === 'string' ? { importKey: v.importKey } : {}),
    ...(typeof v.acquiredAt === 'string' ? { acquiredAt: v.acquiredAt } : {}),
    ...(v.ttTeam === true ? { ttTeam: true } : {}),
    ...(typeof v.sortKey === 'number' && Number.isFinite(v.sortKey) ? { sortKey: v.sortKey } : {}),
    parents: [v.parents?.[0] ? normalizeParent(v.parents[0]) : null, v.parents?.[1] ? normalizeParent(v.parents[1]) : null],
  }
}

function normalizeParent(p: ParentVeteran): ParentVeteran {
  const white = new Map<string, WhiteSpark>()
  for (const s of p.white ?? []) {
    const spark: WhiteSpark =
      s.kind === 'race'
        ? { kind: 'race', race: s.race, stars: s.stars }
        : s.kind === 'scenario'
          ? { kind: 'scenario', scenarioId: s.scenarioId, stars: s.stars }
          : { kind: 'skill', skillId: s.skillId, stars: s.stars }
    if (!white.has(whiteSparkKey(spark))) white.set(whiteSparkKey(spark), spark)
  }
  return {
    traineeId: p.traineeId,
    greenStars: p.greenStars,
    blue: p.blue,
    pink: p.pink,
    white: [...white.values()],
    g1Wins: [...new Set(Array.isArray(p.g1Wins) ? p.g1Wins : [])],
  }
}

/** Returns false when the browser refuses storage (private mode, quota, blocked site data). */
export function saveVeterans(veterans: Veteran[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(veterans))
    return true
  } catch {
    return false
  }
}

const TARGETS_KEY = 'umagluer.targets'

/** Character ids the user usually trains; affinity is scored against them. */
export function loadTargets(): number[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(TARGETS_KEY) ?? '[]')
    return Array.isArray(parsed) ? [...new Set(parsed.filter((n): n is number => Number.isInteger(n)))] : []
  } catch {
    return []
  }
}

export function saveTargets(characterIds: number[]): boolean {
  try {
    localStorage.setItem(TARGETS_KEY, JSON.stringify(characterIds))
    return true
  } catch {
    return false
  }
}
