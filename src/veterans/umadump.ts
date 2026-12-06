// Reads veterans from an umadump export. Both forks write the game's own veteran records:
//   - Werseter/umadump: trained_chara_data.json (or a career's veteran.json)
//   - rockisch/umadump: data.json
// They differ only in how sparks are listed: `factor_info_array` vs `factor_id_array`.

import { loadSparkFactors, loadWinSaddles } from '../data/index.ts'
import type { Catalog } from './catalog.ts'
import type { BlueSpark, ParentVeteran, PinkSpark, Stars, Veteran, WhiteSpark } from './model.ts'

/** A veteran ready to add; the list assigns `id` and `createdAt`. */
export type ImportedVeteran = Omit<Veteran, 'id' | 'createdAt'>

export interface UmadumpResult {
  veterans: ImportedVeteran[]
  /** Records that could not be read, with the reason. */
  skipped: string[]
}

interface RawUmamusume {
  card_id?: unknown
  factor_id_array?: unknown
  factor_info_array?: unknown
  win_saddle_id_array?: unknown
}

interface RawVeteran extends RawUmamusume {
  viewer_id?: unknown
  trained_chara_id?: unknown
  succession_chara_array?: unknown
  /** When the veteran was acquired, e.g. "2024-06-20 12:34:56". */
  create_time?: unknown
}

// Factor group ids of the fixed spark kinds (factor id = group * 100 + stars).
const BLUE: Record<number, BlueSpark> = { 1: 'speed', 2: 'stamina', 3: 'power', 4: 'guts', 5: 'wit' }
const PINK: Record<number, PinkSpark> = {
  11: 'turf',
  12: 'dirt',
  21: 'front',
  22: 'pace',
  23: 'late',
  24: 'end',
  31: 'sprint',
  32: 'mile',
  33: 'medium',
  34: 'long',
}
/** Green (unique skill) sparks use the card id as the group, e.g. 10010102 = card 100101, 2★. */
const MIN_CARD_GROUP = 100000
/** Parent slots in `succession_chara_array`; 11/12 and 21/22 are grandparents. */
const PARENT_POSITIONS = [10, 20] as const

/** Throws with a readable message when the JSON isn't a veteran export. */
export async function readUmadump(json: unknown, catalog: Catalog): Promise<UmadumpResult> {
  const records = findVeteranRecords(json)
  const [factors, saddles] = await Promise.all([loadSparkFactors(), loadWinSaddles()])
  const skillByGroup = new Map(factors.skills.map((f) => [f.group, f.skillId]))
  const raceByGroup = new Map(factors.races.map((f) => [f.group, f.race]))
  const scenarioGroups = new Set(factors.scenarios.map((f) => f.group))
  const raceBySaddle = new Map(saddles.map((s) => [s.id, s.race]))

  const result: UmadumpResult = { veterans: [], skipped: [] }

  function umamusume(raw: RawUmamusume): ParentVeteran | string {
    const traineeId = raw.card_id
    if (!isInt(traineeId)) return 'it has no card id'
    const factorIds = factorIdsOf(raw)
    if (!factorIds) return 'its sparks are missing'

    // Every veteran gets a green spark; when the export has none, assume the minimum.
    let green: Stars = 1
    let blue: ParentVeteran['blue'] | null = null
    let pink: ParentVeteran['pink'] | null = null
    const white = new Map<string, WhiteSpark>()
    for (const id of factorIds) {
      const group = Math.floor(id / 100)
      const stars = id % 100
      // Unknown star counts and spark kinds the app doesn't track are dropped.
      if (stars < 1 || stars > 3) continue
      const s = stars as Stars
      if (group >= MIN_CARD_GROUP) green = s
      else if (BLUE[group]) blue = { type: BLUE[group], stars: s }
      else if (PINK[group]) pink = { type: PINK[group], stars: s }
      else if (skillByGroup.has(group)) {
        const skillId = skillByGroup.get(group)!
        white.set(`skill:${skillId}`, { kind: 'skill', skillId, stars: s })
      } else if (raceByGroup.has(group)) {
        const race = raceByGroup.get(group)!
        white.set(`race:${race}`, { kind: 'race', race, stars: s })
      } else if (scenarioGroups.has(group)) {
        white.set(`scenario:${group}`, { kind: 'scenario', scenarioId: group, stars: s })
      }
    }
    if (!blue || !pink) return 'it has no blue or pink spark'

    const saddleIds = Array.isArray(raw.win_saddle_id_array) ? raw.win_saddle_id_array : []
    const g1Wins = new Set(saddleIds.flatMap((id) => raceBySaddle.get(id) ?? []))
    return { traineeId, greenStars: green, blue, pink, white: [...white.values()], g1Wins: [...g1Wins] }
  }

  records.forEach((raw, i) => {
    const main = umamusume(raw)
    const name = isInt(raw.card_id) ? traineeName(catalog, raw.card_id) : `Record ${i + 1}`
    if (typeof main === 'string') {
      result.skipped.push(`${name}: ${main}.`)
      return
    }
    const ancestors = Array.isArray(raw.succession_chara_array) ? (raw.succession_chara_array as unknown[]) : []
    const parents = PARENT_POSITIONS.map((position) => {
      const p = ancestors.find((a): a is RawUmamusume => isObject(a) && a.position_id === position)
      const parsed = p && umamusume(p)
      return parsed && typeof parsed !== 'string' ? parsed : null
    }) as [ParentVeteran | null, ParentVeteran | null]

    const importKey =
      isInt(raw.viewer_id) && isInt(raw.trained_chara_id)
        ? `umadump:${raw.viewer_id}:${raw.trained_chara_id}`
        : undefined
    const acquiredAt = acquiredAtOf(raw.create_time)
    result.veterans.push({
      ...main,
      parents,
      ...(importKey ? { importKey } : {}),
      ...(acquiredAt ? { acquiredAt } : {}),
    })
  })
  return result
}

/**
 * The export is a list of veteran records. Also accepts a single record (Werseter's
 * per-career veteran.json) and the raw game response the list comes from.
 */
function findVeteranRecords(json: unknown): RawVeteran[] {
  let list: unknown = json
  if (isObject(list) && isObject(list.data)) list = list.data
  if (isObject(list)) list = list.trained_chara ?? list.trained_chara_array ?? (isVeteranRecord(list) ? [list] : list)
  if (!Array.isArray(list) || !list.length || !list.every(isVeteranRecord)) {
    throw new Error(
      'This file doesn’t look like an umadump veteran export. Choose trained_chara_data.json ' +
        '(Werseter/umadump) or data.json (rockisch/umadump).',
    )
  }
  return list
}

function isVeteranRecord(value: unknown): value is RawVeteran {
  return isObject(value) && 'card_id' in value && 'succession_chara_array' in value && factorIdsOf(value) !== null
}

function factorIdsOf(raw: RawUmamusume): number[] | null {
  if (Array.isArray(raw.factor_id_array)) return raw.factor_id_array.filter(isInt)
  if (Array.isArray(raw.factor_info_array)) {
    return raw.factor_info_array.flatMap((f: unknown) => (isObject(f) && isInt(f.factor_id) ? [f.factor_id] : []))
  }
  return null
}

/**
 * The record's acquisition date as an ISO string. The game writes "YYYY-MM-DD HH:MM:SS"
 * without a time zone, read here as UTC; Unix timestamps (seconds or ms) are accepted too.
 */
function acquiredAtOf(value: unknown): string | undefined {
  let ms = NaN
  const text = typeof value === 'string' ? value.trim() : ''
  if (typeof value === 'number' || /^\d+$/.test(text)) {
    const n = Number(value)
    if (n > 0) ms = n < 1e12 ? n * 1000 : n
  } else if (text) {
    const iso = text.replace(' ', 'T')
    ms = Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : `${iso}Z`)
  }
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined
}

function traineeName(catalog: Catalog, traineeId: number) {
  const t = catalog.traineeById.get(traineeId)
  return t ? `${t.name} ${t.title}` : `Unknown umamusume #${traineeId}`
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isInt = (value: unknown): value is number => Number.isInteger(value)
