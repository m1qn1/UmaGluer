// Veteran list (left) and details of the selected veteran (right), plus the icon grid that
// mirrors the game's veteran list.

import { h, uid } from '../ui/dom.ts'
import { portrait } from '../ui/portrait.ts'
import { starDisplay } from '../ui/stars.ts'
import { g1Bonus, SHARED_G1_POINTS, targetAffinities, targetAffinity } from './affinity.ts'
import { type Catalog, characterLabel, characterOf, traineeText, whiteSparkName } from './catalog.ts'
import { type FilterContext, isHidden, loadFilters, saveFilters } from './filters.ts'
import { openFiltersDialog } from './filters-dialog.ts'
import { openVeteranForm } from './form.ts'
import { type ImportOutcome, openImportDialog } from './import-dialog.ts'
import {
  BLUE_SPARKS,
  blueLabel,
  loadTargets,
  loadVeterans,
  type ParentVeteran,
  PINK_SPARKS,
  pinkLabel,
  saveTargets,
  saveVeterans,
  sortByAcquired,
  sortKeyBelow,
  sortTime,
  type Stars,
  type Veteran,
} from './model.ts'
import { openTargetsDialog } from './targets.ts'
import type { ImportedVeteran } from './umadump.ts'

export interface VeteransOptions {
  /** Called with the number of active filters on mount and whenever filters change. */
  onFiltersChange?: (activeCount: number) => void
}

export interface VeteransPanes {
  list: HTMLElement
  detail: HTMLElement
  /** The icon grid of every veteran, in the game's "Date acquired, descending" order. */
  grid: HTMLElement
}

export function mountVeterans(
  { list: listPane, detail: detailPane, grid: gridPane }: VeteransPanes,
  catalog: Catalog,
  options: VeteransOptions = {},
) {
  let veterans = loadVeterans()
  let targets = loadTargets()
  let filters = loadFilters()
  let selectedId: string | null = veterans[0]?.id ?? null
  let saveFailed = false
  const charOf = (traineeId: number) => characterOf(catalog, traineeId)
  const filterContext: FilterContext = {
    // The same score the list shows: best over the targets, or the G1 bonus alone.
    affinity: (v, includeTargets) =>
      (includeTargets ? targetAffinities(catalog.affinity, charOf, v, targets)[0]?.total : undefined) ??
      g1Bonus(v).total,
  }
  /** Veterans not hidden by the active filters. */
  let visible: Veteran[] = []
  /** The veteran profile opened from the grid, if any. */
  let profile: {
    dialog: HTMLDialogElement
    body: HTMLElement
    position: HTMLElement
    moves: HTMLElement
    id: string
  } | null = null

  function update(next: Veteran[], select: string | null) {
    veterans = sortByAcquired(next)
    selectedId = select
    saveFailed = !saveVeterans(veterans)
    render()
  }

  function render() {
    visible = veterans.filter((v) => !isHidden(v, filters, filterContext))
    // Hidden veterans can't stay selected; fall back to the first one still listed.
    if (!visible.some((v) => v.id === selectedId)) selectedId = visible[0]?.id ?? null
    renderList()
    renderDetail()
    renderGrid()
    renderProfile()
  }

  /** First-run screen: what the app is for and the two ways to get veterans in. */
  function emptyState() {
    return h(
      'div',
      { class: 'empty-state' },
      h('div', { class: 'empty-art', 'aria-hidden': 'true' }, '🐎'),
      h('h2', {}, 'No veterans yet'),
      h(
        'p',
        { class: 'muted' },
        'Bring in your veteran list to compare sparks and affinity, and find the ones safe to transfer.',
      ),
      h(
        'div',
        { class: 'empty-actions' },
        h('button', { type: 'button', class: 'btn-primary btn-large', onclick: () => api.openImport() }, 'Import umadump JSON'),
        h('button', { type: 'button', class: 'btn-ghost btn-large', onclick: () => api.openForm() }, '+ Add by hand'),
      ),
    )
  }

  function renderList() {
    const notice = saveFailed
      ? h('p', { class: 'notice', role: 'status' }, "This browser blocked saving, so changes will be lost on reload.")
      : null
    if (!veterans.length) {
      listPane.replaceChildren(emptyState(), notice ?? '')
      detailPane.hidden = true
      return
    }
    const hiddenCount = veterans.length - visible.length
    const n = veterans.length
    // Above the list, so it stays reachable however long the list gets.
    const header = h(
      'div',
      { class: 'list-header' },
      h(
        'p',
        { class: 'filter-notice', role: 'status' },
        hiddenCount
          ? h('span', {}, h('strong', {}, n - hiddenCount), ` to review · ${hiddenCount} kept by filters`)
          : h('span', {}, h('strong', {}, n), ` veteran${n === 1 ? '' : 's'}`),
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'btn-text-danger',
          onclick: () => {
            const tt = veterans.filter((v) => v.ttTeam).length
            const notes = [
              hiddenCount ? `${hiddenCount} hidden by filters` : '',
              tt ? `${tt} marked as TT team` : '',
            ].filter(Boolean)
            const including = notes.length ? `, including ${notes.join(' and ')}` : ''
            if (!confirm(`Delete all ${n} veteran${n === 1 ? '' : 's'}${including}? This cannot be undone.`)) return
            update([], null)
          },
        },
        'Clear all',
      ),
    )
    if (!visible.length) {
      listPane.replaceChildren(
        header,
        h('p', { class: 'empty' }, 'Every veteran passes at least one active filter, so all are hidden.'),
        notice ?? '',
      )
      return
    }
    listPane.replaceChildren(
      header,
      h(
        'ul',
        { class: 'vet-list' },
        ...visible.map((v) => {
          const t = traineeText(catalog, v.traineeId)
          return h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: `vet-item${v.ttTeam ? ' vet-item-tt' : ''}`,
                'aria-current': v.id === selectedId ? 'true' : null,
                onclick: () => {
                  selectedId = v.id
                  render()
                },
              },
              h(
                'span',
                { class: 'vet-head' },
                portrait(charOf(v.traineeId), 'md'),
                h(
                  'span',
                  { class: 'vet-head-text' },
                  h('span', { class: 'vet-name' }, t.name, v.ttTeam ? ttBadge() : null),
                  h('span', { class: 'vet-title' }, t.title),
                ),
              ),
              h(
                'span',
                { class: 'vet-chips', title: 'Total stars across the veteran and its parents' },
                ...sparkTotals(v, (p) => p.blue, BLUE_SPARKS).map((t) => miniChip('blue', t.label, t.stars)),
                ...sparkTotals(v, (p) => p.pink, PINK_SPARKS).map((t) => miniChip('pink', t.label, t.stars)),
              ),
              listAffinity(v),
            ),
          )
        }),
      ),
      notice ?? '',
    )
  }

  function renderDetail() {
    detailPane.hidden = !veterans.length
    const v = veterans.find((x) => x.id === selectedId)
    if (!v) {
      detailPane.replaceChildren(
        h('p', { class: 'empty' }, visible.length ? 'Select a veteran to see its sparks.' : ''),
      )
      return
    }
    detailPane.replaceChildren(veteranArticle(v))
  }

  function veteranArticle(v: Veteran, titleId?: string) {
    const t = traineeText(catalog, v.traineeId)
    return h(
      'article',
      { class: 'vet-detail' },
      h(
        'header',
        { class: 'detail-header' },
        h(
          'div',
          { class: 'detail-title' },
          portrait(charOf(v.traineeId), 'lg'),
          h('div', {}, h('h2', { id: titleId }, t.name, v.ttTeam ? ttBadge() : null), h('p', { class: 'muted' }, t.title)),
        ),
        h(
          'div',
          { class: 'detail-actions' },
          h(
            'button',
            {
              type: 'button',
              class: 'btn-ghost',
              'aria-pressed': String(!!v.ttTeam),
              title: v.ttTeam
                ? 'Remove the TT team mark so this veteran can be deleted'
                : 'Keep this veteran for Team Trials: it is greyed out and can’t be deleted',
              onclick: () => setTtTeam(v.id, !v.ttTeam),
            },
            v.ttTeam ? 'Remove from TT team' : 'Mark as TT team',
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'btn-danger',
              disabled: !!v.ttTeam,
              title: v.ttTeam ? 'TT team veterans can’t be deleted. Remove the TT team mark first.' : null,
              onclick: () => {
                if (v.ttTeam || !confirm(`Delete ${t.name} ${t.title}?`)) return
                const rest = veterans.filter((x) => x.id !== v.id)
                update(rest, selectedId === v.id ? (rest[0]?.id ?? null) : selectedId)
              },
            },
            'Delete',
          ),
        ),
      ),
      h('h3', {}, 'Sparks'),
      h('ul', { class: 'sparks' }, ...allSparks(v)),
      v.white.length ? null : h('p', { class: 'muted small' }, 'No white sparks.'),
      g1WinsLine(v.g1Wins),
      h('h3', {}, 'Affinity'),
      affinityDetail(v),
      h('h3', {}, 'Parents'),
      h('div', { class: 'parent-grid' }, ...v.parents.map((p, i) => parentCard(p, i + 1))),
    )
  }

  function setTtTeam(id: string, on: boolean) {
    update(
      veterans.map((x) => {
        if (x.id !== id) return x
        const { ttTeam: _, ...rest } = x
        return on ? { ...rest, ttTeam: true } : rest
      }),
      selectedId,
    )
  }

  function renderGrid() {
    const hint = h(
      'div',
      { class: 'grid-hint small' },
      h(
        'p',
        { class: 'grid-legend-row' },
        h('span', { class: 'legend-item' }, h('span', { class: 'grid-legend', 'aria-hidden': 'true' }), 'To review (not kept by filters)'),
        h('span', { class: 'legend-item' }, h('span', { class: 'grid-legend grid-legend-tt', 'aria-hidden': 'true' }), 'TT team, locked'),
        h('span', { class: 'legend-item muted' }, 'Click an icon to open the veteran'),
      ),
      h(
        'details',
        { class: 'hint-box' },
        h('summary', {}, 'How to match the game’s order'),
        h(
        'p',
        {},
        'Sort your in-game veteran list by ',
        h('strong', {}, 'Date acquired, descending'),
        ' to match this list. Imported veterans are ordered by the date the game recorded. Manually added ' +
          'ones go on top, and a batch added with “Save & add another” keeps the order you entered it in, so ' +
          'add them from the top of the game’s list. If one ends up out of place, click it and move it.',
      ),
      ),
    )
    if (!veterans.length) {
      gridPane.replaceChildren(hint, h('p', { class: 'empty' }, 'No veterans yet.'))
      return
    }
    const shown = new Set(visible.map((v) => v.id))
    gridPane.replaceChildren(
      hint,
      h(
        'ol',
        { class: 'vet-grid' },
        ...veterans.map((v, i) => {
          const t = traineeText(catalog, v.traineeId)
          const flagged = shown.has(v.id)
          const label = `${i + 1}. ${t.name} ${t.title}${v.ttTeam ? ', TT team' : ''}${flagged ? ', not hidden by filters' : ''}`
          return h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: `grid-cell${flagged ? ' grid-cell-flagged' : ''}${v.ttTeam ? ' grid-cell-tt' : ''}`,
                title: label,
                'aria-label': label,
                onclick: () => openProfile(v.id),
              },
              portrait(charOf(v.traineeId), 'xl'),
              h('span', { class: 'grid-pos', 'aria-hidden': 'true' }, i + 1),
            ),
          )
        }),
      ),
    )
  }

  function openProfile(id: string) {
    const titleId = uid('dialog-title')
    const body = h('div', { class: 'modal-body' })
    const position = h('span', { class: 'muted small' })
    const moves = h('span', { class: 'profile-moves' })
    const dialog = h(
      'dialog',
      { class: 'modal', 'aria-labelledby': titleId },
      h(
        'div',
        { class: 'modal-form' },
        h(
          'header',
          { class: 'modal-header' },
          h('div', { class: 'profile-nav' }, position, moves),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => dialog.close() }, '×'),
        ),
        body,
      ),
    )
    dialog.addEventListener('close', () => {
      dialog.remove()
      if (profile?.dialog === dialog) profile = null
    })
    profile = { dialog, body, position, moves, id }
    renderProfile(titleId)
    document.body.append(dialog)
    dialog.showModal()
  }

  /** Refreshes the open profile after a change, or closes it when its veteran was deleted. */
  function renderProfile(titleId = profile?.dialog.getAttribute('aria-labelledby') ?? undefined) {
    if (!profile) return
    const index = veterans.findIndex((x) => x.id === profile!.id)
    const v = veterans[index]
    if (!v) {
      profile.dialog.close()
      return
    }
    const hidden = !visible.some((x) => x.id === v.id)
    profile.position.textContent = `#${index + 1} of ${veterans.length} by date acquired`
    profile.moves.replaceChildren(
      moveButton(v.id, -1, index === 0),
      moveButton(v.id, 1, index === veterans.length - 1),
    )
    profile.body.replaceChildren(
      hidden ? h('p', { class: 'filter-notice' }, 'Hidden by active filters in the Veterans tab.') : '',
      veteranArticle(v, titleId),
    )
  }

  function moveButton(id: string, by: -1 | 1, disabled: boolean) {
    const label = by < 0 ? 'Move up (newer)' : 'Move down (older)'
    return h(
      'button',
      { type: 'button', class: 'btn-ghost btn-small', title: label, 'aria-label': label, disabled, onclick: () => move(id, by) },
      by < 0 ? '↑' : '↓',
    )
  }

  /** Swaps the veteran with its neighbour in the list: -1 moves it up (newer), 1 down. */
  function move(id: string, by: -1 | 1) {
    const i = veterans.findIndex((v) => v.id === id)
    const j = i + by
    if (i < 0 || j < 0 || j >= veterans.length) return
    const next = [...veterans]
    const [a, b] = [next[i], next[j]]
    // Swap their times and their slots: the sort is stable, so equal times keep the swapped slots.
    next[i] = { ...b, sortKey: sortTime(a) }
    next[j] = { ...a, sortKey: sortTime(b) }
    update(next, selectedId)
  }

  function allSparks(p: ParentVeteran) {
    return [
      sparkChip('green', 'Green', traineeText(catalog, p.traineeId).green, p.greenStars),
      sparkChip('blue', 'Blue', blueLabel(p.blue.type), p.blue.stars),
      sparkChip('pink', 'Pink', pinkLabel(p.pink.type), p.pink.stars),
      ...p.white.map((w) =>
        sparkChip(
          'white',
          'White',
          whiteSparkName(catalog, w),
          w.stars,
          w.kind === 'skill' ? null : h('span', { class: 'badge badge-muted' }, w.kind === 'race' ? 'G1 race' : 'Scenario'),
        ),
      ),
    ]
  }

  function parentCard(p: ParentVeteran | null, n: number) {
    if (!p) {
      return h('section', { class: 'parent-card' }, h('h4', {}, `Parent ${n}`), h('p', { class: 'muted small' }, 'Not set'))
    }
    const t = traineeText(catalog, p.traineeId)
    return h(
      'section',
      { class: 'parent-card' },
      h('h4', {}, `Parent ${n}`),
      h(
        'p',
        { class: 'parent-name' },
        portrait(charOf(p.traineeId)),
        h('span', {}, t.name, ' ', h('span', { class: 'muted' }, t.title)),
      ),
      h('ul', { class: 'sparks' }, ...allSparks(p)),
      g1WinsLine(p.g1Wins),
    )
  }

  /** Best score over the targets, or the G1 bonus alone when there are none. */
  function listAffinity(v: Veteran) {
    const best = targetAffinities(catalog.affinity, charOf, v, targets)[0]
    if (best) {
      return h(
        'span',
        { class: 'vet-affinity' },
        h('span', { class: 'affinity-score' }, best.total),
        h('span', { class: 'muted' }, ' affinity · best for '),
        portrait(best.targetCharacterId, 'xs'),
        h('span', { class: 'muted' }, ` ${characterLabel(catalog, best.targetCharacterId)}`),
      )
    }
    return h(
      'span',
      { class: 'vet-affinity' },
      h('span', { class: 'affinity-score' }, `+${g1Bonus(v).total}`),
      h('span', { class: 'muted' }, ' G1 affinity'),
    )
  }

  function affinityDetail(v: Veteran) {
    const bonus = g1Bonus(v)
    const g1Rows = bonus.parents.map((p, i) => {
      const who = p
        ? [portrait(charOf(p.parent.traineeId), 'xs'), ` ${traineeText(catalog, p.parent.traineeId).name}`]
        : ['not set']
      const shared = p?.shared.length ? p.shared.join(', ') : 'no shared G1 wins'
      return h('li', {}, `Parent ${i + 1} (`, ...who, '): ', h('span', { class: 'muted' }, shared), ` +${p?.points ?? 0}`)
    })

    const g1Part = h(
      'div',
      { class: 'affinity-g1' },
      h('p', {}, 'G1 bonus ', h('strong', {}, `+${bonus.total}`), h('span', { class: 'muted small' }, ` (${SHARED_G1_POINTS} per G1 won by both the veteran and a parent)`)),
      h('ul', { class: 'affinity-g1-list small' }, ...g1Rows),
    )

    const editTargets = h('button', { type: 'button', class: 'btn-ghost', onclick: openTargets }, targets.length ? 'Edit targets' : 'Add target trainees')
    if (!targets.length) {
      return h(
        'div',
        { class: 'affinity' },
        g1Part,
        h('p', { class: 'muted small' }, 'Add the trainees you usually train to see this veteran’s full affinity as a parent for each.'),
        editTargets,
      )
    }

    const rows = targets
      .map((t) => ({ t, a: targetAffinity(catalog.affinity, charOf, v, t) }))
      .sort((x, y) => (y.a?.total ?? -1) - (x.a?.total ?? -1))
    const table = h(
      'table',
      { class: 'affinity-table' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', { scope: 'col' }, 'Target'),
          h('th', { scope: 'col', title: 'Relation points between the trainee and this veteran' }, 'Veteran'),
          h('th', { scope: 'col', title: 'Relation points shared by the trainee, this veteran and parent 1' }, 'Parent 1'),
          h('th', { scope: 'col', title: 'Relation points shared by the trainee, this veteran and parent 2' }, 'Parent 2'),
          h('th', { scope: 'col' }, 'G1'),
          h('th', { scope: 'col' }, 'Total'),
        ),
      ),
      h(
        'tbody',
        {},
        ...rows.map(({ t, a }, i) =>
          h(
            'tr',
            { class: i === 0 && a ? 'is-best' : null },
            h('th', { scope: 'row' }, h('span', { class: 'with-portrait' }, portrait(t), characterLabel(catalog, t))),
            ...(a
              ? [
                  h('td', {}, a.direct),
                  h('td', {}, a.viaParents[0]),
                  h('td', {}, a.viaParents[1]),
                  h('td', {}, a.g1),
                  h('td', { class: 'affinity-total' }, a.total),
                ]
              : [h('td', { colspan: 5, class: 'muted' }, 'Same umamusume as the veteran')]),
          ),
        ),
      ),
    )

    return h(
      'div',
      { class: 'affinity' },
      h('div', { class: 'table-scroll' }, table),
      h(
        'p',
        { class: 'muted small' },
        'Affinity this veteran brings as one parent, as GameTora calculates it. The other parent adds its own share on top.',
      ),
      g1Part,
      editTargets,
    )
  }

  function openTargets() {
    openTargetsDialog(catalog, targets, (next) => {
      targets = next
      saveFailed = !saveTargets(targets) || saveFailed
      render()
    })
  }

  function openFilters() {
    openFiltersDialog(catalog, filters, targets.length > 0, (next) => {
      filters = next
      saveFailed = !saveFilters(filters) || saveFailed
      options.onFiltersChange?.(filters.filter((f) => f.active).length)
      render()
    })
  }

  /** Adds imported veterans, replacing ones imported before (same import key). */
  function importVeterans(imported: ImportedVeteran[]): ImportOutcome {
    const next = [...veterans]
    const indexByKey = new Map(next.flatMap((v, i) => (v.importKey ? [[v.importKey, i] as const] : [])))
    const createdAt = new Date().toISOString()
    const addedIds = new Set<string>()
    let added = 0
    let updated = 0
    for (const imp of imported) {
      const i = imp.importKey === undefined ? undefined : indexByKey.get(imp.importKey)
      if (i !== undefined) {
        // Keep the TT team mark and any manual move: they're set here, not in the game export.
        const old = next[i]
        next[i] = {
          ...imp,
          id: old.id,
          createdAt: old.createdAt,
          ...(old.ttTeam ? { ttTeam: true } : {}),
          ...(old.sortKey !== undefined ? { sortKey: old.sortKey } : {}),
        }
        updated++
        continue
      }
      const v: Veteran = { ...imp, id: crypto.randomUUID(), createdAt }
      if (v.importKey) indexByKey.set(v.importKey, next.length)
      next.push(v)
      addedIds.add(v.id)
      added++
    }
    // Select the newest added veteran, which is the first of them in the sorted list.
    update(next, sortByAcquired(next).find((v) => addedIds.has(v.id))?.id ?? selectedId)
    return { added, updated }
  }

  const api = {
    openForm: () => {
      // One batch per opening of the form: the first veteran goes on top, and each one saved with
      // "Save & add another" goes right below the previous, so copying the game's newest-first
      // list from the top keeps its order.
      let previousId: string | null = null
      openVeteranForm(catalog, (v) => {
        const added = { ...v, sortKey: sortKeyBelow(veterans, previousId) }
        previousId = v.id
        update([...veterans, added], v.id)
      })
    },
    openImport: () => openImportDialog(catalog, importVeterans),
    openTargets,
    openFilters,
  }
  render()
  options.onFiltersChange?.(filters.filter((f) => f.active).length)
  return api
}

/** Stars per spark type summed over the veteran and its parents, highest first. */
function sparkTotals<T extends string>(
  v: Veteran,
  pick: (p: ParentVeteran) => { type: T; stars: Stars },
  order: readonly { value: T; label: string }[],
) {
  const totals = new Map<T, number>()
  for (const p of [v, ...v.parents]) {
    if (!p) continue
    const s = pick(p)
    totals.set(s.type, (totals.get(s.type) ?? 0) + s.stars)
  }
  return order
    .filter((o) => totals.has(o.value))
    .map((o) => ({ label: o.label, stars: totals.get(o.value)! }))
    .sort((a, b) => b.stars - a.stars)
}

function ttBadge() {
  return h('span', { class: 'badge badge-muted tt-badge' }, 'TT team')
}

function g1WinsLine(wins: string[]) {
  return h(
    'p',
    { class: 'g1-line small' },
    h('span', { class: 'muted' }, 'G1 wins: '),
    wins.length ? wins.join(', ') : h('span', { class: 'muted' }, 'none recorded'),
  )
}

function sparkChip(color: string, kind: string, name: string, stars: Stars, extra: Node | null = null) {
  return h(
    'li',
    { class: `spark spark-${color}` },
    h('span', { class: 'spark-kind' }, kind),
    h('span', { class: 'spark-name' }, name),
    starDisplay(stars),
    extra,
  )
}

function miniChip(color: string, name: string, stars: number) {
  return h(
    'span',
    { class: `mini-chip spark-${color}`, 'aria-label': `${name} ${stars} stars` },
    `${name} ${stars}`,
    h('span', { class: 'star-icon on', 'aria-hidden': 'true' }),
  )
}
