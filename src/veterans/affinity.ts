// Affinity (compatibility) as GameTora computes it for the global server.
//
// Full formula for a trainee T with parents P1, P2 and grandparents G11, G12, G21, G22:
//   relation(T, P1) + relation(T, P2) + relation(P1, P2)
//   + relation(T, P1, G11) + relation(T, P1, G12) + relation(T, P2, G21) + relation(T, P2, G22)
//   + 3 × shared G1 wins for (P1, P2), (P1, G11), (P1, G12), (P2, G21), (P2, G22)
// where relation(...) sums the points of every affinity group holding all those characters.
//
// A veteran here is a future parent and its own parents are the grandparents. Without the
// other parent, what it brings is its "parent affinity": the terms above that involve it and
// not P2. Only the G1 part needs no trainee.

import type { AffinityGroup } from '../data/index.ts'
import type { ParentVeteran, Veteran } from './model.ts'

/** Points per G1 race won by both umamusume in a pair (GameTora's "modern" mode, all servers). */
export const SHARED_G1_POINTS = 3

export interface AffinityIndex {
  /** Groups each character belongs to. */
  groupsByCharacter: Map<number, AffinityGroup[]>
}

export function buildAffinityIndex(groups: AffinityGroup[]): AffinityIndex {
  const groupsByCharacter = new Map<number, AffinityGroup[]>()
  for (const g of groups) {
    for (const c of g.characters) {
      const list = groupsByCharacter.get(c) ?? []
      list.push(g)
      groupsByCharacter.set(c, list)
    }
  }
  return { groupsByCharacter }
}

/** Sum of points of the groups that contain every given character. */
export function relation(index: AffinityIndex, characterIds: number[]): number {
  const [first, ...rest] = characterIds
  let total = 0
  for (const g of index.groupsByCharacter.get(first) ?? []) {
    if (rest.every((c) => g.characters.includes(c))) total += g.points
  }
  return total
}

export function sharedG1Wins(a: ParentVeteran, b: ParentVeteran): string[] {
  const other = new Set(b.g1Wins)
  return a.g1Wins.filter((r) => other.has(r))
}

export interface ParentG1Bonus {
  parent: ParentVeteran
  shared: string[]
  points: number
}

/** The trainee-independent part: shared G1 wins between the veteran and each of its parents. */
export function g1Bonus(v: Veteran): { total: number; parents: (ParentG1Bonus | null)[] } {
  const parents = v.parents.map((p) => {
    if (!p) return null
    const shared = sharedG1Wins(v, p)
    return { parent: p, shared, points: shared.length * SHARED_G1_POINTS }
  })
  return { total: parents.reduce((sum, p) => sum + (p?.points ?? 0), 0), parents }
}

export interface TargetAffinity {
  targetCharacterId: number
  /** relation(trainee, veteran) */
  direct: number
  /** relation(trainee, veteran, parent) per parent; 0 for an empty slot. */
  viaParents: [number, number]
  g1: number
  total: number
}

/**
 * The veteran's parent affinity for a target trainee, or null when the target is the same
 * character as the veteran (it can't be its own parent).
 */
export function targetAffinity(
  index: AffinityIndex,
  characterOf: (traineeId: number) => number | undefined,
  v: Veteran,
  targetCharacterId: number,
): TargetAffinity | null {
  const vet = characterOf(v.traineeId)
  if (vet === undefined || vet === targetCharacterId) return null

  const direct = relation(index, [targetCharacterId, vet])
  const viaParents = v.parents.map((p) => {
    const c = p ? characterOf(p.traineeId) : undefined
    // A grandparent that is the trainee's own character adds nothing (as on GameTora).
    return c === undefined || c === targetCharacterId ? 0 : relation(index, [targetCharacterId, vet, c])
  }) as [number, number]
  const g1 = g1Bonus(v).total
  return { targetCharacterId, direct, viaParents, g1, total: direct + viaParents[0] + viaParents[1] + g1 }
}

/** Scores against every target, best first. */
export function targetAffinities(
  index: AffinityIndex,
  characterOf: (traineeId: number) => number | undefined,
  v: Veteran,
  targets: number[],
): TargetAffinity[] {
  return targets
    .flatMap((t) => targetAffinity(index, characterOf, v, t) ?? [])
    .sort((a, b) => b.total - a.total)
}
