// Game data the veteran UI needs, loaded once and indexed.

import { loadAffinityGroups, loadG1Races, loadReleasedTrainees, loadSkills, loadTrainees } from '../data/index.ts'
import type { Skill, Trainee } from '../data/index.ts'
import { type AffinityIndex, buildAffinityIndex } from './affinity.ts'
import type { WhiteSpark } from './model.ts'

export interface RaceOption {
  name: string
  /** e.g. "Tokyo · 2400m turf" */
  detail: string
}

export interface CharacterOption {
  id: number
  name: string
}

export interface Catalog {
  /** Released trainees, sorted by name, for picking. */
  trainees: Trainee[]
  /** Every known trainee, so saved veterans still resolve. */
  traineeById: Map<number, Trainee>
  skillById: Map<number, Skill>
  /** Skills that can appear as white sparks: normal (white) and gold skills. */
  whiteSkills: Skill[]
  /** G1 races merged by name, alphabetical (for search). */
  races: RaceOption[]
  /** The same races in career order (for checklists). */
  racesByCareer: RaceOption[]
  /** Characters with a released trainee, by name. */
  characters: CharacterOption[]
  characterName: Map<number, string>
  affinity: AffinityIndex
}

export async function loadCatalog(): Promise<Catalog> {
  const [released, all, skills, races, affinityGroups] = await Promise.all([
    loadReleasedTrainees(),
    loadTrainees(),
    loadSkills(),
    loadG1Races(),
    loadAffinityGroups(),
  ])

  // g1-races.json is already in career order; Map keeps first-seen order.
  const byName = new Map<string, RaceOption>()
  for (const r of races) {
    if (!byName.has(r.name)) {
      byName.set(r.name, { name: r.name, detail: `${r.track.name} · ${r.distance}m ${r.surface}` })
    }
  }

  const characterName = new Map(all.map((t) => [t.characterId, t.name]))
  const characters = [...new Map(released.map((t) => [t.characterId, { id: t.characterId, name: t.name }])).values()]

  return {
    trainees: [...released].sort((a, b) => a.name.localeCompare(b.name) || a.title.localeCompare(b.title)),
    traineeById: new Map(all.map((t) => [t.id, t])),
    skillById: new Map(skills.map((s) => [s.id, s])),
    // Rarity 1 = white, 2 = gold. Costless ones are scenario/event bonuses, not sparkable.
    whiteSkills: skills
      .filter((s) => s.rarity <= 2 && s.cost !== null)
      .sort((a, b) => a.name.localeCompare(b.name)),
    races: [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)),
    racesByCareer: [...byName.values()],
    characters: characters.sort((a, b) => a.name.localeCompare(b.name)),
    characterName,
    affinity: buildAffinityIndex(affinityGroups),
  }
}

export const characterOf = (catalog: Catalog, traineeId: number) => catalog.traineeById.get(traineeId)?.characterId

export const characterLabel = (catalog: Catalog, characterId: number) =>
  catalog.characterName.get(characterId) ?? `Unknown umamusume #${characterId}`

/** The trainee's own unique skill, which is its green spark. */
export function uniqueSkill(catalog: Catalog, trainee: Trainee): Skill | undefined {
  // Some 3★ cards also list their upgraded unique; the first entry is the original.
  return catalog.skillById.get(trainee.skills.unique[0])
}

export function traineeText(catalog: Catalog, traineeId: number) {
  const t = catalog.traineeById.get(traineeId)
  return t
    ? { name: t.name, title: t.title, green: uniqueSkill(catalog, t)?.name ?? 'Unknown unique skill' }
    : { name: `Unknown umamusume #${traineeId}`, title: '', green: 'Unknown unique skill' }
}

export function whiteSparkName(catalog: Catalog, spark: WhiteSpark): string {
  return spark.kind === 'race'
    ? spark.race
    : (catalog.skillById.get(spark.skillId)?.name ?? `Unknown skill #${spark.skillId}`)
}
