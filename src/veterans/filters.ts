// Saved veteran filters. Each filter is a set of minimums that must all be met; a veteran
// that passes at least one active filter is strong enough to keep, so it is hidden and the
// list shows only the weaker veterans left to consider for transfer. Filters are independent
// "keep" rules (e.g. one per running style): passing any one of them is enough.
//
// Reading, normalising and evaluating filters is done by @m1qn1/uma-core, the same code
// UmaOverGlued runs on the game screen.

import { parseFilters } from '@m1qn1/uma-core'
import type { FilterScope, VeteranFilter } from '@m1qn1/uma-core'

export type { AffinityCondition, FilterCondition, FilterScope, SparkCondition, VeteranFilter } from '@m1qn1/uma-core'

/** Highest possible stars of one spark: three umamusume with 3★ each, or the veteran alone. */
export const MAX_STARS: Record<FilterScope, number> = { total: 9, veteran: 3 }

const STORAGE_KEY = 'umagluer.filters'

/** Stored data may be hand-edited or from a future version; what can't be understood is dropped. */
export function loadFilters(): VeteranFilter[] {
  try {
    return parseFilters(localStorage.getItem(STORAGE_KEY) ?? '[]')
  } catch {
    // Storage blocked.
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
