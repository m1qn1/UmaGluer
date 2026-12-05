// Loads the global-server data produced by scripts/sync-gametora.ts.
// `?url` makes Vite emit each JSON as a separate content-hashed file, so it is
// fetched only when needed and browsers re-download it only after a data update.

import metaUrl from './generated/meta.json?url'
import traineesUrl from './generated/trainees.json?url'
import skillsUrl from './generated/skills.json?url'
import g1RacesUrl from './generated/g1-races.json?url'
import affinityUrl from './generated/affinity.json?url'
import sparkFactorsUrl from './generated/spark-factors.json?url'
import winSaddlesUrl from './generated/win-saddles.json?url'
import type { AffinityGroup, DataMeta, G1Race, Skill, SparkFactors, Trainee, WinSaddle } from './types.ts'

export type * from './types.ts'

const cache = new Map<string, Promise<unknown>>()

function load<T>(url: string): Promise<T> {
  let pending = cache.get(url)
  if (!pending) {
    pending = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`Failed to load ${url}: HTTP ${res.status}`)
      return res.json()
    })
    pending.catch(() => cache.delete(url))
    cache.set(url, pending)
  }
  return pending as Promise<T>
}

export const loadMeta = () => load<DataMeta>(metaUrl)
export const loadTrainees = () => load<Trainee[]>(traineesUrl)
export const loadSkills = () => load<Skill[]>(skillsUrl)
export const loadG1Races = () => load<G1Race[]>(g1RacesUrl)
export const loadAffinityGroups = () => load<AffinityGroup[]>(affinityUrl)
export const loadSparkFactors = () => load<SparkFactors>(sparkFactorsUrl)
export const loadWinSaddles = () => load<WinSaddle[]>(winSaddlesUrl)

/** Trainees whose global release date has passed (the list can include announced ones). */
export async function loadReleasedTrainees(today = new Date()): Promise<Trainee[]> {
  const date = today.toISOString().slice(0, 10)
  return (await loadTrainees()).filter((t) => t.releaseDate <= date)
}

export async function loadSkillsById(): Promise<Map<number, Skill>> {
  return new Map((await loadSkills()).map((s) => [s.id, s]))
}
