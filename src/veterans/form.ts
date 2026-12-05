// "Add veteran" modal.

import type { Trainee } from '../data/index.ts'
import { combobox, type ComboOption } from '../ui/combobox.ts'
import { h, uid } from '../ui/dom.ts'
import { starPicker } from '../ui/stars.ts'
import { type Catalog, uniqueSkill } from './catalog.ts'
import {
  BLUE_SPARKS,
  type BlueSpark,
  PINK_SPARKS,
  type ParentVeteran,
  type PinkSpark,
  type Veteran,
  type WhiteSpark,
} from './model.ts'

export function openVeteranForm(catalog: Catalog, onCreate: (veteran: Veteran) => void): void {
  const traineeOptions: ComboOption[] = catalog.trainees.map((t) => ({
    value: String(t.id),
    label: t.name,
    detail: t.title,
    inputText: `${t.name} ${t.title}`,
  }))
  const whiteOptions: ComboOption[] = [
    ...catalog.whiteSkills.map((s) => ({
      value: `skill:${s.id}`,
      label: s.name,
      detail: s.rarity === 2 ? 'Gold skill' : 'Skill',
    })),
    ...catalog.races.map((r) => ({ value: `race:${r.name}`, label: r.name, detail: `G1 race · ${r.detail}` })),
  ]

  const veteran = traineeFields(catalog, traineeOptions, true)
  const parents = [traineeFields(catalog, traineeOptions, false), traineeFields(catalog, traineeOptions, false)]

  const whiteList = h('ul', { class: 'white-rows' })
  const whiteRows: WhiteRow[] = []
  const addWhiteRow = () => {
    const row = whiteRow(whiteOptions, () => {
      whiteRows.splice(whiteRows.indexOf(row), 1)
      row.el.remove()
    })
    whiteRows.push(row)
    whiteList.append(row.el)
    return row
  }
  addWhiteRow()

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
      section('Veteran', veteran.el),
      section(
        'White sparks',
        h('p', { class: 'hint' }, 'Skills or G1 races. Leave a row empty to skip it.'),
        whiteList,
        h(
          'button',
          { type: 'button', class: 'btn-ghost', onclick: () => addWhiteRow().combo.input.focus() },
          '+ Add white spark',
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
      h('button', { type: 'submit', class: 'btn-primary' }, 'Create'),
    ),
  )

  function submit(e: SubmitEvent) {
    e.preventDefault()
    error.textContent = ''
    const main = veteran.value()
    if (!main) return // the required picker blocks submit before this

    const white: WhiteSpark[] = []
    const seen = new Set<string>()
    for (const row of whiteRows) {
      const picked = row.combo.value
      if (!picked) continue
      if (seen.has(picked.value)) {
        error.textContent = `"${picked.label}" is added as a white spark more than once.`
        row.combo.input.focus()
        return
      }
      seen.add(picked.value)
      white.push(row.value()!)
    }

    onCreate({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      ...main,
      white,
      parents: [parents[0].value(), parents[1].value()],
    })
    dialog.close()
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

/**
 * Umamusume picker plus its green (auto, stars only), blue and pink sparks.
 * For the veteran itself the picker is required and the sparks always show; for a parent
 * the picker is optional and the sparks appear once one is chosen.
 */
function traineeFields(catalog: Catalog, options: ComboOption[], isVeteran: boolean) {
  const green = starPicker('Green spark stars')
  const greenName = h('span', { class: 'spark-name' })
  const blue = sparkSelect('blue', 'Blue spark', BLUE_SPARKS)
  const pink = sparkSelect('pink', 'Pink spark', PINK_SPARKS)
  const sparks = h(
    'ul',
    { class: 'spark-rows' },
    h('li', { class: 'spark-row spark-green' }, h('span', { class: 'spark-tag' }, 'Green'), greenName, green.el),
    blue.el,
    pink.el,
  )

  let trainee: Trainee | null = null
  const combo = combobox({
    options,
    placeholder: 'Search umamusume…',
    required: isVeteran,
    requiredMessage: 'Choose the veteran umamusume.',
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

  return {
    el,
    combo,
    value(): ParentVeteran | null {
      if (!trainee) return null
      return {
        traineeId: trainee.id,
        greenStars: green.value,
        blue: { type: blue.select.value as BlueSpark, stars: blue.stars.value },
        pink: { type: pink.select.value as PinkSpark, stars: pink.stars.value },
      }
    },
  }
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

type WhiteRow = ReturnType<typeof whiteRow>

function whiteRow(options: ComboOption[], onRemove: () => void) {
  const stars = starPicker('White spark stars')
  const mainParent = h('input', { type: 'checkbox' })
  const combo = combobox({
    options,
    placeholder: 'Search skills or G1 races…',
    onChange: (o) => {
      // Only skills can be marked as the main parent skill.
      const isRace = !!o?.value.startsWith('race:')
      mainParent.disabled = isRace
      if (isRace) mainParent.checked = false
    },
  })
  combo.input.setAttribute('aria-label', 'White spark')

  const el = h(
    'li',
    { class: 'spark-row spark-white' },
    combo.el,
    stars.el,
    h('label', { class: 'check' }, mainParent, 'Main parent'),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove white spark', onclick: onRemove }, '×'),
  )

  return {
    el,
    combo,
    value(): WhiteSpark | null {
      const picked = combo.value
      if (!picked) return null
      const [kind, key] = splitOnce(picked.value, ':')
      return kind === 'race'
        ? { kind: 'race', race: key, stars: stars.value }
        : { kind: 'skill', skillId: Number(key), stars: stars.value, mainParent: mainParent.checked }
    },
  }
}

function splitOnce(text: string, separator: string): [string, string] {
  const i = text.indexOf(separator)
  return [text.slice(0, i), text.slice(i + separator.length)]
}
