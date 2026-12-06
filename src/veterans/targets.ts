// "Target trainees" dialog: the characters the user usually trains. Affinity is scored
// against them so veterans can be compared by how useful they are as parents.

import { combobox } from '../ui/combobox.ts'
import { h, uid } from '../ui/dom.ts'
import { portrait } from '../ui/portrait.ts'
import { type Catalog, characterLabel } from './catalog.ts'

export function openTargetsDialog(catalog: Catalog, initial: number[], onChange: (targets: number[]) => void): void {
  let targets = [...initial]
  const titleId = uid('dialog-title')
  const dialog = h('dialog', { class: 'modal modal-narrow', 'aria-labelledby': titleId })
  const list = h('ul', { class: 'target-list' })

  const set = (next: number[]) => {
    targets = next
    onChange(targets)
    render()
  }

  let combo = makeCombo()
  const comboSlot = h('div', {}, combo.el)

  function makeCombo() {
    const c = combobox({
      options: catalog.characters.map((ch) => ({
        value: String(ch.id),
        label: ch.name,
        icon: () => portrait(ch.id),
      })),
      placeholder: 'Add a trainee…',
      isAvailable: (o) => !targets.includes(Number(o.value)),
      onChange: (o) => {
        if (!o) return
        set([...targets, Number(o.value)])
        // Start over with an empty picker, ready for the next one.
        combo = makeCombo()
        comboSlot.replaceChildren(combo.el)
        combo.input.focus()
      },
    })
    c.input.setAttribute('aria-label', 'Add target trainee')
    return c
  }

  function render() {
    list.replaceChildren(
      ...(targets.length
        ? targets.map((id) =>
            h(
              'li',
              { class: 'target-chip' },
              portrait(id, 'xs'),
              h('span', {}, characterLabel(catalog, id)),
              h(
                'button',
                {
                  type: 'button',
                  class: 'icon-btn',
                  'aria-label': `Remove ${characterLabel(catalog, id)}`,
                  onclick: () => set(targets.filter((t) => t !== id)),
                },
                '×',
              ),
            ),
          )
        : [h('li', { class: 'muted small' }, 'No targets yet.')]),
    )
  }
  render()

  dialog.append(
    h(
      'div',
      { class: 'modal-form' },
      h(
        'header',
        { class: 'modal-header' },
        h('h2', { id: titleId }, 'Target trainees'),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => dialog.close() }, '×'),
      ),
      h(
        'div',
        { class: 'modal-body' },
        h(
          'p',
          { class: 'hint' },
          'The umamusume you usually train. Each veteran is scored by its affinity as a parent for ' +
            'each of them, so you can see which veterans are worth keeping.',
        ),
        list,
        comboSlot,
      ),
      h(
        'footer',
        { class: 'modal-footer' },
        h('button', { type: 'button', class: 'btn-primary', onclick: () => dialog.close() }, 'Done'),
      ),
    ),
  )
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
  combo.input.focus()
}
