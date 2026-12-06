// "Add veteran" modal.

import type { Trainee } from '../data/index.ts'
import { combobox, type ComboOption } from '../ui/combobox.ts'
import { h, uid } from '../ui/dom.ts'
import { portrait } from '../ui/portrait.ts'
import { starPicker } from '../ui/stars.ts'
import { type Catalog, type RaceOption, uniqueSkill } from './catalog.ts'
import {
  BLUE_SPARKS,
  type BlueSpark,
  PINK_SPARKS,
  type ParentVeteran,
  type PinkSpark,
  type Veteran,
  type WhiteSpark,
} from './model.ts'

/**
 * Opens the form. "Save & add another" calls `onCreate` and reopens it with `added` naming the
 * veteran just saved, so the caller can keep one batch going (each one goes below the last).
 */
export function openVeteranForm(catalog: Catalog, onCreate: (veteran: Veteran) => void, added?: string): void {
  const traineeOptions: ComboOption[] = catalog.trainees.map((t) => ({
    value: String(t.id),
    label: t.name,
    detail: t.title,
    inputText: `${t.name} ${t.title}`,
    icon: () => portrait(t.characterId),
  }))
  const whiteOptions: ComboOption[] = [
    ...catalog.whiteSkills.map((s) => ({
      value: `skill:${s.id}`,
      label: s.name,
      detail: 'Skill',
    })),
    ...catalog.races.map((r) => ({ value: `race:${r.name}`, label: r.name, detail: `G1 race · ${r.detail}` })),
    ...catalog.scenarios.map((s) => ({ value: `scenario:${s.id}`, label: s.name, detail: 'Scenario' })),
  ]

  // The veteran and its parents must be three different characters (any outfit), so each
  // picker hides characters already chosen in the other two.
  const slots: TraineeFields[] = []
  const takenElsewhere = (self: TraineeFields, option: ComboOption) => {
    const characterId = catalog.traineeById.get(Number(option.value))?.characterId
    return slots.some((s) => s !== self && s.trainee?.characterId === characterId)
  }
  const fields = (isVeteran: boolean) =>
    traineeFields(catalog, traineeOptions, whiteOptions, isVeteran, takenElsewhere)
  const veteran = fields(true)
  const parents = [fields(false), fields(false)]
  slots.push(veteran, ...parents)

  const error = h('p', { class: 'form-error', role: 'alert' })
  const titleId = uid('dialog-title')
  const dialog = h('dialog', { class: 'modal', 'aria-labelledby': titleId })

  const form = h(
    'form',
    { class: 'modal-form', onsubmit: submit },
    h(
      'header',
      { class: 'modal-header' },
      h('h2', { id: titleId }, 'Add veteran'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => dialog.close() }, '×'),
    ),
    h(
      'div',
      { class: 'modal-body' },
      added
        ? h(
            'p',
            { class: 'form-note form-note-ok', role: 'status' },
            `Added ${added}. The next veteran goes right below it.`,
          )
        : h(
            'p',
            { class: 'form-note' },
            'Adding several veterans? Sort the in-game veteran list by ',
            h('strong', {}, 'Date acquired, descending'),
            ' and add them from the top, using ',
            h('strong', {}, 'Save & add another'),
            '. The first one goes on top here and each next one right below it, matching the game.',
          ),
      section(
        'Veteran',
        veteran.el,
        h(
          'p',
          { class: 'hint' },
          'White sparks: skills, G1 races or scenarios, each once per umamusume. When this veteran is a parent, ' +
            'its own white sparks count as main-parent sparks and its parents’ as grandparent sparks.',
        ),
        h(
          'p',
          { class: 'hint' },
          'G1 wins are the races each umamusume won, separate from race sparks. Every G1 won by both ' +
            'the veteran and a parent adds 3 affinity.',
        ),
      ),
      section(
        'Parents',
        h(
          'div',
          { class: 'parent-grid' },
          ...parents.map((p, i) => h('div', { class: 'parent-card' }, h('h3', {}, `Parent ${i + 1}`), p.el)),
        ),
      ),
    ),
    h(
      'footer',
      { class: 'modal-footer' },
      error,
      h('button', { type: 'button', class: 'btn-ghost', onclick: () => dialog.close() }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn-ghost', value: 'another' }, 'Save & add another'),
      h('button', { type: 'submit', class: 'btn-primary' }, added ? 'Create & close' : 'Create'),
    ),
  )

  function submit(e: SubmitEvent) {
    e.preventDefault()
    error.textContent = ''
    const main = veteran.value()
    if (!main) return // the required picker blocks submit before this

    const [p1, p2] = [parents[0].value(), parents[1].value()]
    // The pickers already hide taken characters; this only guards against a slip through.
    const characters = [main, p1, p2].flatMap((p) => (p ? [catalog.traineeById.get(p.traineeId)?.characterId] : []))
    if (new Set(characters).size !== characters.length) {
      error.textContent = 'The veteran and its parents must be different umamusume.'
      return
    }

    onCreate({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...main, parents: [p1, p2] })
    dialog.close()
    if ((e.submitter as HTMLButtonElement | null)?.value === 'another') {
      const t = catalog.traineeById.get(main.traineeId)
      openVeteranForm(catalog, onCreate, t ? `${t.name} ${t.title}` : 'the veteran')
    }
  }

  dialog.append(form)
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
  veteran.combo.input.focus()
}

function section(title: string, ...children: Node[]) {
  return h('fieldset', { class: 'form-section' }, h('legend', {}, title), ...children)
}

type TraineeFields = ReturnType<typeof traineeFields>

/**
 * Umamusume picker plus its green (auto, stars only), blue, pink and white sparks.
 * For the veteran itself the picker is required and the sparks always show; for a parent
 * the picker is optional and the sparks appear once one is chosen.
 */
function traineeFields(
  catalog: Catalog,
  options: ComboOption[],
  whiteOptions: ComboOption[],
  isVeteran: boolean,
  takenElsewhere: (self: TraineeFields, option: ComboOption) => boolean,
) {
  const green = starPicker('Green spark stars')
  const greenName = h('span', { class: 'spark-name' })
  const blue = sparkSelect('blue', 'Blue spark', BLUE_SPARKS)
  const pink = sparkSelect('pink', 'Pink spark', PINK_SPARKS)
  const white = whiteSparkList(whiteOptions, isVeteran ? 1 : 0)
  const wins = g1WinsPicker(catalog.racesByCareer)
  const sparks = h(
    'div',
    { class: 'trainee-sparks' },
    h(
      'ul',
      { class: 'spark-rows' },
      h('li', { class: 'spark-row spark-green' }, h('span', { class: 'spark-tag' }, 'Green'), greenName, green.el),
      blue.el,
      pink.el,
    ),
    white.el,
    wins.el,
  )

  let trainee: Trainee | null = null
  const combo = combobox({
    options,
    placeholder: 'Search umamusume…',
    required: isVeteran,
    requiredMessage: 'Choose the veteran umamusume.',
    isAvailable: (o) => !takenElsewhere(self, o),
    onChange: (o) => {
      trainee = o ? (catalog.traineeById.get(Number(o.value)) ?? null) : null
      update()
    },
  })

  function update() {
    const skill = trainee && uniqueSkill(catalog, trainee)
    greenName.textContent = trainee ? (skill?.name ?? 'Unknown unique skill') : 'Unique skill of the chosen umamusume'
    greenName.classList.toggle('muted', !trainee)
    if (!isVeteran) {
      sparks.hidden = !trainee
      // Hidden required fields would block submit, so only require them while shown.
      blue.select.required = pink.select.required = !!trainee
    }
  }
  if (isVeteran) blue.select.required = pink.select.required = true
  update()

  const el = h(
    'div',
    { class: 'trainee-fields' },
    h('label', { class: 'field-label', for: combo.input.id }, 'Umamusume'),
    combo.el,
    sparks,
  )

  const self = {
    el,
    combo,
    get trainee() {
      return trainee
    },
    value(): ParentVeteran | null {
      if (!trainee) return null
      return {
        traineeId: trainee.id,
        greenStars: green.value,
        blue: { type: blue.select.value as BlueSpark, stars: blue.stars.value },
        pink: { type: pink.select.value as PinkSpark, stars: pink.stars.value },
        white: white.value(),
        g1Wins: wins.value(),
      }
    },
  }
  return self
}

function sparkSelect(
  color: 'blue' | 'pink',
  label: string,
  choices: readonly { value: string; label: string }[],
) {
  const select = h(
    'select',
    { 'aria-label': label },
    h('option', { value: '' }, 'Choose…'),
    ...choices.map((c) => h('option', { value: c.value }, c.label)),
  )
  const stars = starPicker(`${label} stars`)
  const el = h(
    'li',
    { class: `spark-row spark-${color}` },
    h('span', { class: 'spark-tag' }, color === 'blue' ? 'Blue' : 'Pink'),
    select,
    stars.el,
  )
  return { el, select, stars }
}

/** Checklist of G1 races won, collapsed by default since most umamusume win only a few. */
function g1WinsPicker(races: RaceOption[]) {
  const count = h('span', { class: 'g1-count' }, '0')
  const boxes = races.map((r) => h('input', { type: 'checkbox', value: r.name }))
  const refresh = () => {
    count.textContent = String(boxes.filter((b) => b.checked).length)
  }
  const el = h(
    'details',
    { class: 'g1-wins' },
    h('summary', {}, 'G1 wins ', count),
    h(
      'div',
      { class: 'g1-grid', onchange: refresh },
      ...races.map((r, i) =>
        h('label', { class: 'g1-option' }, boxes[i], h('span', {}, r.name), h('span', { class: 'combo-detail' }, r.detail)),
      ),
    ),
  )
  return {
    el,
    value: () => boxes.filter((b) => b.checked).map((b) => b.value),
  }
}

/** One umamusume's white sparks. Each skill or race can be picked in only one row. */
function whiteSparkList(options: ComboOption[], initialRows: number) {
  const list = h('ul', { class: 'white-rows' })
  const rows: WhiteRow[] = []

  const add = () => {
    const row: WhiteRow = whiteRow(
      options,
      (o) => !rows.some((r) => r !== row && r.combo.value?.value === o.value),
      () => {
        rows.splice(rows.indexOf(row), 1)
        row.el.remove()
      },
    )
    rows.push(row)
    list.append(row.el)
    return row
  }
  for (let i = 0; i < initialRows; i++) add()

  const el = h(
    'div',
    { class: 'white-sparks' },
    list,
    h('button', { type: 'button', class: 'btn-ghost', onclick: () => add().combo.input.focus() }, '+ Add white spark'),
  )

  return {
    el,
    /** Rows left empty are skipped. */
    value(): WhiteSpark[] {
      return rows.flatMap((r) => r.value() ?? [])
    },
  }
}

type WhiteRow = ReturnType<typeof whiteRow>

function whiteRow(options: ComboOption[], isAvailable: (o: ComboOption) => boolean, onRemove: () => void) {
  const stars = starPicker('White spark stars')
  const combo = combobox({
    options,
    placeholder: 'Search skills, G1 races or scenarios…',
    isAvailable,
    onChange: () => {},
  })
  combo.input.setAttribute('aria-label', 'White spark')

  const el = h(
    'li',
    { class: 'spark-row spark-white' },
    h('span', { class: 'spark-tag' }, 'White'),
    combo.el,
    stars.el,
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove white spark', onclick: onRemove }, '×'),
  )

  return {
    el,
    combo,
    value(): WhiteSpark | null {
      const picked = combo.value
      if (!picked) return null
      const [kind, key] = splitOnce(picked.value, ':')
      switch (kind) {
        case 'race':
          return { kind: 'race', race: key, stars: stars.value }
        case 'scenario':
          return { kind: 'scenario', scenarioId: Number(key), stars: stars.value }
        default:
          return { kind: 'skill', skillId: Number(key), stars: stars.value }
      }
    },
  }
}

function splitOnce(text: string, separator: string): [string, string] {
  const i = text.indexOf(separator)
  return [text.slice(0, i), text.slice(i + separator.length)]
}
