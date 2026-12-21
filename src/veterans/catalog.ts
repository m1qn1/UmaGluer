// Game data the veteran UI needs, loaded once and indexed, and the shared veteran logic
// (umadump import, filters, affinity) from @m1qn1/uma-core.

import initUmaCore, { UmaCore } from '@m1qn1/uma-core'
import {
  loadAffinityGroups,
  loadG1Races,
  loadMeta,
  loadReleasedTrainees,
  loadSkills,
  loadSparkFactors,
  loadTrainees,
  loadWinSaddles,
} from '../data/index.ts'
import type { Skill, Trainee } from '../data/index.ts'
import type { WhiteSpark } from './model.ts'

export interface RaceOption {
  name: string
  /** e.g. "Tokyo · 2400m turf" */
  detail: string
}

export interface ScenarioOption {
  /** Factor group id, as stored in scenario white sparks. */
  id: number
  name: string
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
  /** Skills that can appear as white sparks (white skills only; gold ones are inherited as their white version). */
  whiteSkills: Skill[]
  /** G1 races merged by name, alphabetical (for search). */
  races: RaceOption[]
  /** The same races in career order (for checklists). */
  racesByCareer: RaceOption[]
  /** Scenarios that give a white spark, in release order. */
  scenarios: ScenarioOption[]
  /** Characters with a released trainee, by name. */
  characters: CharacterOption[]
  characterName: Map<number, string>
  /** umadump import, filters and affinity, over the same game data. */
  core: UmaCore
}

export async function loadCatalog(): Promise<Catalog> {
  const [released, all, skills, races, affinityGroups, sparkFactors, winSaddles, meta] = await Promise.all([
    loadReleasedTrainees(),
    loadTrainees(),
    loadSkills(),
    loadG1Races(),
    loadAffinityGroups(),
    loadSparkFactors(),
    loadWinSaddles(),
    loadMeta(),
    // Fetches and compiles the .wasm next to the module.
    initUmaCore(),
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
    // Rarity 1 = white. Gold skills can't be sparked (only their white version is inherited);
    // costless ones are scenario/event bonuses, not sparkable.
    whiteSkills: skills
      .filter((s) => s.rarity === 1 && s.cost !== null)
      .sort((a, b) => a.name.localeCompare(b.name)),
    races: [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)),
    racesByCareer: [...byName.values()],
    scenarios: sparkFactors.scenarios.map((s) => ({ id: s.group, name: s.name })),
    characters: characters.sort((a, b) => a.name.localeCompare(b.name)),
    characterName,
    core: new UmaCore({ trainees: all, affinity: affinityGroups, sparkFactors, winSaddles, meta }),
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
  switch (spark.kind) {
    case 'skill':
      return catalog.skillById.get(spark.skillId)?.name ?? `Unknown skill #${spark.skillId}`
    case 'race':
      return spark.race
    case 'scenario':
      return scenarioName(catalog, spark.scenarioId)
  }
}

export const scenarioName = (catalog: Catalog, id: number) =>
  catalog.scenarios.find((s) => s.id === id)?.name ?? `Unknown scenario #${id}`
