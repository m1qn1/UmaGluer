// "Filters" dialog: the saved filters (switch on/off, delete) and a builder for a new one.

import { combobox, type ComboOption } from '../ui/combobox.ts'
import { h, uid } from '../ui/dom.ts'
import { starPicker } from '../ui/stars.ts'
import { type Catalog, scenarioName } from './catalog.ts'
import {
  exportFiltersJson,
  type FilterCondition,
  FILTERS_FILE_NAME,
  type FilterScope,
  MAX_STARS,
  mergeFilters,
  type SparkCondition,
  type VeteranFilter,
} from './filters.ts'
import { BLUE_SPARKS, type BlueSpark, blueLabel, PINK_SPARKS, type PinkSpark, pinkLabel } from './model.ts'

export function openFiltersDialog(
  catalog: Catalog,
  initial: VeteranFilter[],
  hasTargets: boolean,
  onChange: (filters: VeteranFilter[]) => void,
): void {
  let filters = [...initial]
  const titleId = uid('dialog-title')
  const dialog = h('dialog', { class: 'modal', 'aria-labelledby': titleId })
  const list = h('ul', { class: 'filter-list' })
  const error = h('p', { class: 'form-error', role: 'alert' })
  // Result of an import or export.
  const status = h('p', { class: 'form-note form-note-ok', role: 'status', hidden: true })
  const showStatus = (text: string, ok = true) => {
    status.textContent = text
    status.classList.toggle('form-note-ok', ok)
    status.hidden = false
  }

  const exportButton = h(
    'button',
    {
      type: 'button',
      class: 'btn-ghost btn-small',
      title: 'Save your filters as a file, to import in UmaOverGlued or another browser',
      onclick: exportFilters,
    },
    'Export',
  )
  const importFile = h('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onchange: () => void importFilters(),
  })
  const importButton = h(
    'button',
    {
      type: 'button',
      class: 'btn-ghost btn-small',
      title: 'Add filters exported from UmaGluer or UmaOverGlued',
      onclick: () => importFile.click(),
    },
    'Import',
  )

  const set = (next: VeteranFilter[]) => {
    filters = next
    onChange(filters)
    exportButton.disabled = filters.length === 0
  }
  exportButton.disabled = filters.length === 0

  function exportFilters() {
    const url = URL.createObjectURL(new Blob([exportFiltersJson(filters)], { type: 'application/json' }))
    const link = h('a', { href: url, download: FILTERS_FILE_NAME })
    document.body.append(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    showStatus(`Exported ${filters.length} filter${filters.length === 1 ? '' : 's'} to ${FILTERS_FILE_NAME}.`)
  }

  async function importFilters() {
    const picked = importFile.files?.[0]
    importFile.value = ''
    if (!picked) return
    const { next, added, replaced } = mergeFilters(filters, await picked.text())
    if (!added && !replaced) {
      showStatus(`No filters could be read from ${picked.name}.`, false)
      return
    }
    set(next)
    renderList()
    showStatus(
      `Imported from ${picked.name}: ${added} new` + (replaced ? `, ${replaced} updated (same filter).` : '.'),
    )
  }

  function renderList() {
    list.replaceChildren(
      ...(filters.length
        ? filters.map(filterItem)
        : [h('li', { class: 'muted small' }, 'No filters yet. Build one below.')]),
    )
  }

  function filterItem(f: VeteranFilter) {
    const toggleId = uid('filter-active')
    const li = h(
      'li',
      { class: 'filter-item' },
      h('input', {
        type: 'checkbox',
        id: toggleId,
        class: 'switch',
        checked: f.active,
        title: 'Active',
        // Updated in place so the switch keeps keyboard focus.
        onchange: (e: Event) => {
          const active = (e.target as HTMLInputElement).checked
          li.classList.toggle('is-off', !active)
          set(filters.map((x) => (x.id === f.id ? { ...x, active } : x)))
        },
      }),
      h(
        'label',
        { class: 'filter-text', for: toggleId },
        h('span', { class: 'filter-name' }, f.name),
        h('span', { class: 'muted small' }, describeFilter(catalog, f)),
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'icon-btn',
          'aria-label': `Delete filter ${f.name}`,
          onclick: () => {
            set(filters.filter((x) => x.id !== f.id))
            renderList()
            builder.name.focus()
          },
        },
        '×',
      ),
    )
    li.classList.toggle('is-off', !f.active)
    return li
  }

  let builder = filterBuilder(catalog, hasTargets)
  const builderSlot = h('div', {}, builder.el)

  function submit(e: SubmitEvent) {
    e.preventDefault()
    error.textContent = ''
    const conditions = builder.value()
    if (!conditions.length) {
      error.textContent = 'Add at least one condition: an affinity value or a spark.'
      return
    }
    set([...filters, { id: crypto.randomUUID(), name: builder.name.value.trim(), active: true, conditions }])
    renderList()
    // Start over with an empty builder for the next filter.
    builder = filterBuilder(catalog, hasTargets)
    builderSlot.replaceChildren(builder.el)
    builder.name.focus()
  }

  renderList()
  dialog.append(
    h(
      'form',
      { class: 'modal-form', onsubmit: submit },
      h(
        'header',
        { class: 'modal-header' },
        h('h2', { id: titleId }, 'Filters'),
        h(
          'div',
          { class: 'modal-header-actions' },
          importButton,
          exportButton,
          importFile,
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => dialog.close() }, '×'),
        ),
      ),
      h(
        'div',
        { class: 'modal-body' },
        h(
          'section',
          { class: 'form-section' },
          h('h3', { class: 'section-title' }, 'Your filters'),
          h(
            'p',
            { class: 'hint' },
            'Each filter sets minimums a strong veteran meets. A veteran that passes any active filter ' +
              'is hidden, leaving the weaker ones to consider for transfer. Switch a filter off to bring ' +
              'its veterans back without deleting it.',
          ),
          h(
            'p',
            { class: 'filter-warning', role: 'note' },
            h('strong', {}, 'Heads up: '),
            'a veteran only needs to pass one active filter to be hidden. All conditions inside a ' +
              'filter must be met, but filters don’t combine — e.g. with a Pace Chaser filter and a ' +
              'Late Surger filter both on, a veteran that meets either one is hidden. To require ' +
              'several things at once, put them in the same filter.',
          ),
          list,
          status,
        ),
        h('section', { class: 'form-section' }, h('h3', { class: 'section-title' }, 'New filter'), builderSlot),
      ),
      h(
        'footer',
        { class: 'modal-footer' },
        error,
        h('button', { type: 'button', class: 'btn-ghost', onclick: () => dialog.close() }, 'Close'),
        h('button', { type: 'submit', class: 'btn-primary' }, 'Add filter'),
      ),
    ),
  )
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
  builder.name.focus()
}

/** Name, affinity, and spark conditions split into "total" and "veteran only" sections. */
function filterBuilder(catalog: Catalog, hasTargets: boolean) {
  const name = h('input', {
    type: 'text',
    id: uid('filter-name'),
    required: true,
    pattern: '.*\\S.*',
    maxlength: 60,
    autocomplete: 'off',
    placeholder: 'e.g. Keep speed parents',
  })

  const affinityValue = h('input', {
    type: 'number',
    class: 'number-input',
    min: 0,
    step: 1,
    inputmode: 'numeric',
    placeholder: 'Any',
    'aria-label': 'Minimum affinity',
  })
  const includeTargets = h('input', { type: 'checkbox', checked: hasTargets })

  const scopes = {
    total: conditionSection(catalog, 'total'),
    veteran: conditionSection(catalog, 'veteran'),
  }

  const el = h(
    'div',
    { class: 'filter-builder' },
    h('div', { class: 'trainee-fields' }, h('label', { class: 'field-label', for: name.id }, 'Filter name'), name),
    scopeBox(
      'Affinity',
      h('div', { class: 'inline-row' }, h('span', {}, 'Affinity at least'), affinityValue),
      h('label', { class: 'check' }, includeTargets, 'Include target trainees’ affinity'),
      h(
        'p',
        { class: 'hint' },
        'Off: only the G1 bonus (G1 races won by both the veteran and a parent). On: the best affinity ' +
          'over your target trainees, as shown in the list. Leave the value empty to skip affinity.',
      ),
    ),
    scopeBox(
      'Total — veteran and both parents',
      h('p', { class: 'hint' }, `Minimum stars of the spark added up over all three umamusume (up to ${MAX_STARS.total}).`),
      scopes.total.el,
    ),
    scopeBox(
      'Veteran only',
      h('p', { class: 'hint' }, `Minimum stars of the spark on the veteran itself, ignoring its parents.`),
      scopes.veteran.el,
    ),
  )

  return {
    el,
    name,
    value(): FilterCondition[] {
      const affinity: FilterCondition[] =
        affinityValue.value === ''
          ? []
          : [
              {
                kind: 'affinity',
                value: affinityValue.valueAsNumber,
                includeTargets: includeTargets.checked,
              },
            ]
      return [...affinity, ...scopes.total.value(), ...scopes.veteran.value()]
    },
  }
}

function scopeBox(title: string, ...children: Node[]) {
  return h('fieldset', { class: 'filter-scope' }, h('legend', {}, title), ...children)
}

type ConditionKind = SparkCondition['kind']

const ADD_BUTTONS: { kind: ConditionKind; label: string }[] = [
  { kind: 'blue', label: '+ Blue spark' },
  { kind: 'pink', label: '+ Pink spark' },
  { kind: 'skill', label: '+ Skill spark' },
  { kind: 'race', label: '+ Race spark' },
  { kind: 'scenario', label: '+ Scenario spark' },
]

function conditionSection(catalog: Catalog, scope: FilterScope) {
  const rows: ConditionRow[] = []
  const list = h('ul', { class: 'spark-rows' })

  const add = (kind: ConditionKind) => {
    const row: ConditionRow = conditionRow(catalog, kind, scope, () => {
      rows.splice(rows.indexOf(row), 1)
      row.el.remove()
    })
    rows.push(row)
    list.append(row.el)
    row.focus()
  }

  const el = h(
    'div',
    { class: 'condition-section' },
    list,
    h(
      'div',
      { class: 'add-buttons' },
      ...ADD_BUTTONS.map((b) => h('button', { type: 'button', class: 'btn-ghost btn-small', onclick: () => add(b.kind) }, b.label)),
    ),
  )

  return {
    el,
    value: (): SparkCondition[] => rows.map((r) => r.value()),
  }
}

type ConditionRow = ReturnType<typeof conditionRow>

const ROW_TAGS: Record<ConditionKind, { tag: string; color: string }> = {
  blue: { tag: 'Blue', color: 'blue' },
  pink: { tag: 'Pink', color: 'pink' },
  skill: { tag: 'Skill', color: 'white' },
  race: { tag: 'Race', color: 'white' },
  scenario: { tag: 'Scenario', color: 'white' },
}

/** One spark condition: which spark and its minimum stars. */
function conditionRow(catalog: Catalog, kind: ConditionKind, scope: FilterScope, onRemove: () => void) {
  const scopeLabel = scope === 'total' ? 'Total' : 'Veteran'
  const picker = sparkPicker(catalog, kind)
  const magnitude = magnitudeInput(scope, `${scopeLabel} ${ROW_TAGS[kind].tag.toLowerCase()} spark minimum stars`)

  const el = h(
    'li',
    { class: `spark-row spark-${ROW_TAGS[kind].color}` },
    h('span', { class: 'spark-tag' }, ROW_TAGS[kind].tag),
    picker.el,
    h('span', { class: 'muted small' }, 'at least'),
    magnitude.el,
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove condition', onclick: onRemove }, '×'),
  )

  return {
    el,
    focus: () => picker.focus(),
    /** Only called after form validation, so the picker holds a choice. */
    value(): SparkCondition {
      const base = { scope, stars: magnitude.value }
      const v = picker.value()
      switch (kind) {
        case 'blue':
          return { kind, spark: v as BlueSpark, ...base }
        case 'pink':
          return { kind, spark: v as PinkSpark, ...base }
        case 'skill':
          return { kind, skillId: Number(v), ...base }
        case 'race':
          return { kind, race: v, ...base }
        case 'scenario':
          return { kind, scenarioId: Number(v), ...base }
      }
    },
  }
}

function sparkPicker(catalog: Catalog, kind: ConditionKind) {
  if (kind === 'blue' || kind === 'pink') {
    const choices = kind === 'blue' ? BLUE_SPARKS : PINK_SPARKS
    const select = h(
      'select',
      { required: true, 'aria-label': kind === 'blue' ? 'Blue spark' : 'Pink spark' },
      h('option', { value: '' }, 'Choose…'),
      ...choices.map((c) => h('option', { value: c.value }, c.label)),
    )
    return { el: select, focus: () => select.focus(), value: () => select.value }
  }

  const text = {
    skill: { placeholder: 'Search skills…', required: 'Choose a skill from the list.', label: 'Skill spark' },
    race: { placeholder: 'Search G1 races…', required: 'Choose a G1 race from the list.', label: 'Race spark' },
    scenario: { placeholder: 'Search scenarios…', required: 'Choose a scenario from the list.', label: 'Scenario spark' },
  }[kind]
  const options: ComboOption[] =
    kind === 'skill'
      ? catalog.whiteSkills.map((s) => ({
          value: String(s.id),
          label: s.name,
          detail: 'Skill',
        }))
      : kind === 'race'
        ? catalog.races.map((r) => ({ value: r.name, label: r.name, detail: r.detail }))
        : catalog.scenarios.map((s) => ({ value: String(s.id), label: s.name, detail: 'Scenario' }))
  const combo = combobox({
    options,
    placeholder: text.placeholder,
    required: true,
    requiredMessage: text.required,
    onChange: () => {},
  })
  combo.input.setAttribute('aria-label', text.label)
  return { el: combo.el, focus: () => combo.input.focus(), value: () => combo.value?.value ?? '' }
}

/** Star picker for one umamusume (1–3); a number field for totals (1–9). */
function magnitudeInput(scope: FilterScope, label: string) {
  if (scope === 'veteran') {
    const stars = starPicker(label)
    return { el: stars.el, get value(): number { return stars.value } }
  }
  const input = h('input', {
    type: 'number',
    class: 'number-input',
    min: 1,
    max: MAX_STARS.total,
    step: 1,
    value: 1,
    required: true,
    inputmode: 'numeric',
    'aria-label': label,
  })
  return {
    el: h('span', { class: 'inline-row' }, input, h('span', { class: 'star-icon on star-suffix', 'aria-hidden': 'true' })),
    get value(): number {
      return input.valueAsNumber
    },
  }
}

export function describeFilter(catalog: Catalog, f: VeteranFilter): string {
  return f.conditions.map((c) => describeCondition(catalog, c)).join(' · ')
}

function describeCondition(catalog: Catalog, c: FilterCondition): string {
  if (c.kind === 'affinity') {
    return `Affinity ≥ ${c.value} (${c.includeTargets ? 'with targets' : 'G1 only'})`
  }
  const scope = c.scope === 'total' ? 'Total' : 'Veteran'
  return `${scope} ${sparkName(catalog, c)} ≥ ${c.stars}★`
}

function sparkName(catalog: Catalog, c: SparkCondition): string {
  switch (c.kind) {
    case 'blue':
      return blueLabel(c.spark)
    case 'pink':
      return pinkLabel(c.spark)
    case 'skill':
      return catalog.skillById.get(c.skillId)?.name ?? `Unknown skill #${c.skillId}`
    case 'race':
      return c.race
    case 'scenario':
      return scenarioName(catalog, c.scenarioId)
  }
}
