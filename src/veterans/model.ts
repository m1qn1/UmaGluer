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
  | { kind: 'skill'; skillId: number; stars: Stars; mainParent: boolean }
  /** G1 race, keyed by name (variants of one race share it). */
  | { kind: 'race'; race: string; stars: Stars }

/** A parent's sparks: the green spark is the trainee's unique skill, so only its stars are stored. */
export interface ParentVeteran {
  traineeId: number
  greenStars: Stars
  blue: TypedSpark<BlueSpark>
  pink: TypedSpark<PinkSpark>
}

export interface Veteran extends ParentVeteran {
  id: string
  createdAt: string
  white: WhiteSpark[]
  parents: [ParentVeteran | null, ParentVeteran | null]
}

export const blueLabel = (v: BlueSpark) => BLUE_SPARKS.find((s) => s.value === v)?.label ?? v
export const pinkLabel = (v: PinkSpark) => PINK_SPARKS.find((s) => s.value === v)?.label ?? v

const STORAGE_KEY = 'umagluer.veterans'

export function loadVeterans(): Veteran[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? (parsed as Veteran[]) : []
  } catch {
    return []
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
