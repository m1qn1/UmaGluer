// Loads the global-server game data from @m1qn1/uma-core (synced from GameTora there).
// `?url` makes Vite emit each JSON as a separate content-hashed file, so it is
// fetched only when needed and browsers re-download it only after a data update.

import metaUrl from '@m1qn1/uma-core/data/meta.json?url'
import traineesUrl from '@m1qn1/uma-core/data/trainees.json?url'
import skillsUrl from '@m1qn1/uma-core/data/skills.json?url'
import g1RacesUrl from '@m1qn1/uma-core/data/g1-races.json?url'
import affinityUrl from '@m1qn1/uma-core/data/affinity.json?url'
import sparkFactorsUrl from '@m1qn1/uma-core/data/spark-factors.json?url'
import winSaddlesUrl from '@m1qn1/uma-core/data/win-saddles.json?url'
import type { AffinityGroup, DataMeta, G1Race, Skill, SparkFactors, Trainee, WinSaddle } from '@m1qn1/uma-core/types'

export type * from '@m1qn1/uma-core/types'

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
