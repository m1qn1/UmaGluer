import { h, uid } from './dom.ts'
import type { Stars } from '../veterans/model.ts'

const STAR_VALUES: Stars[] = [1, 2, 3]

/** A 1-3 star magnitude picker built on radio inputs, so arrow keys work. */
export function starPicker(label: string, initial: Stars = 1) {
  const name = uid('stars')
  let value = initial
  const el = h('span', { class: 'star-picker', role: 'radiogroup', 'aria-label': label })
  const labels = STAR_VALUES.map((n) => {
    const input = h('input', {
      type: 'radio',
      name,
      value: n,
      checked: n === initial,
      'aria-label': `${n} star${n > 1 ? 's' : ''}`,
      onchange: () => {
        value = n
        paint()
      },
    })
    return h('label', { class: 'star', title: `${n} star${n > 1 ? 's' : ''}` }, input, h('span', { class: 'star-icon', 'aria-hidden': 'true' }))
  })
  el.append(...labels)

  function paint() {
    labels.forEach((l, i) => l.classList.toggle('on', i < value))
  }
  paint()

  return {
    el,
    get value() {
      return value
    },
  }
}

/** Read-only star display: three game-style star icons, the first `stars` of them lit. */
export function starDisplay(stars: Stars) {
  return h(
    'span',
    { class: 'star-display', role: 'img', 'aria-label': `${stars} of 3 stars` },
    ...STAR_VALUES.map((n) => h('span', { class: n <= stars ? 'star-icon on' : 'star-icon', 'aria-hidden': 'true' })),
  )
}
