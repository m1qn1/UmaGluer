import { h, uid } from './dom.ts'

export interface ComboOption {
  value: string
  label: string
  /** Secondary text shown next to the label and included in search. */
  detail?: string
  /** Text placed in the input once chosen. Defaults to `label`. */
  inputText?: string
  /** Builds an icon shown before the label, and in the input once chosen. */
  icon?: () => Node
}

interface ComboConfig {
  options: ComboOption[]
  placeholder: string
  required?: boolean
  requiredMessage?: string
  /** Hides options that can't be chosen right now (checked each time the list opens). */
  isAvailable?: (option: ComboOption) => boolean
  onChange: (option: ComboOption | null) => void
}

/** A searchable single-select: type to filter, arrows + Enter or click to choose. */
export function combobox(cfg: ComboConfig) {
  const id = uid('combo')
  const listId = `${id}-list`
  const input = h('input', {
    id,
    type: 'text',
    class: 'combo-input',
    role: 'combobox',
    autocomplete: 'off',
    spellcheck: 'false',
    'aria-autocomplete': 'list',
    'aria-expanded': 'false',
    'aria-controls': listId,
    placeholder: cfg.placeholder,
  })
  const list = h('ul', { id: listId, class: 'combo-list', role: 'listbox', hidden: true })
  const iconSlot = h('span', { class: 'combo-icon', hidden: true })
  const el = h('div', { class: 'combo' }, iconSlot, input, list)

  let selected: ComboOption | null = null
  let matches: ComboOption[] = []
  let active = -1

  const textOf = (o: ComboOption) => o.inputText ?? o.label

  function showIcon() {
    const icon = selected?.icon?.()
    iconSlot.replaceChildren(icon ?? '')
    iconSlot.hidden = !icon
    el.classList.toggle('combo-has-icon', !!icon)
  }

  function validate() {
    input.setCustomValidity(
      cfg.required && !selected ? (cfg.requiredMessage ?? 'Choose an option from the list.') : '',
    )
  }
  validate()

  function filter() {
    const query = input.value.trim().toLowerCase()
    const showAll = !query || (selected !== null && input.value === textOf(selected))
    const available = cfg.isAvailable ? cfg.options.filter(cfg.isAvailable) : cfg.options
    matches = showAll
      ? available
      : available.filter((o) => `${o.label} ${o.detail ?? ''}`.toLowerCase().includes(query))
    const current = selected ? matches.indexOf(selected) : -1
    active = current >= 0 ? current : matches.length ? 0 : -1
  }

  function render() {
    if (!matches.length) {
      list.replaceChildren(h('li', { class: 'combo-empty' }, 'No matches'))
    } else {
      list.replaceChildren(
        ...matches.map((o, i) =>
          h(
            'li',
            {
              id: `${id}-o${i}`,
              role: 'option',
              class: i === active ? 'active' : null,
              'aria-selected': String(o === selected),
              onmousedown: (e: MouseEvent) => {
                e.preventDefault() // keep focus in the input
                choose(o)
              },
            },
            h('span', { class: 'combo-main' }, o.icon?.() ?? null, h('span', { class: 'combo-label' }, o.label)),
            o.detail ? h('span', { class: 'combo-detail' }, o.detail) : null,
          ),
        ),
      )
    }
    highlight()
  }

  function highlight() {
    list.querySelector('.active')?.classList.remove('active')
    const li = active >= 0 ? list.children[active] : undefined
    if (li) {
      li.classList.add('active')
      li.scrollIntoView({ block: 'nearest' })
      input.setAttribute('aria-activedescendant', li.id)
    } else {
      input.removeAttribute('aria-activedescendant')
    }
  }

  function open() {
    filter()
    render()
    list.hidden = false
    input.setAttribute('aria-expanded', 'true')
  }

  function close() {
    list.hidden = true
    input.setAttribute('aria-expanded', 'false')
    input.removeAttribute('aria-activedescendant')
  }

  function choose(o: ComboOption) {
    const changed = o !== selected
    selected = o
    input.value = textOf(o)
    validate()
    showIcon()
    close()
    if (changed) cfg.onChange(o)
  }

  function move(delta: number) {
    if (list.hidden) return open()
    if (!matches.length) return
    active = (active + delta + matches.length) % matches.length
    highlight()
  }

  input.addEventListener('click', () => {
    if (list.hidden) open()
  })
  input.addEventListener('input', () => {
    if (selected) {
      selected = null
      validate()
      showIcon()
      cfg.onChange(null)
    }
    open()
  })
  input.addEventListener('blur', () => {
    close()
    // Only list choices count; drop leftover search text.
    input.value = selected ? textOf(selected) : ''
  })
  input.addEventListener('keydown', (e) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        move(1)
        break
      case 'ArrowUp':
        e.preventDefault()
        move(-1)
        break
      case 'Enter':
        if (!list.hidden) {
          e.preventDefault() // don't submit the form
          if (active >= 0) choose(matches[active])
        }
        break
      case 'Escape':
        if (!list.hidden) {
          e.preventDefault() // close the list, not the dialog
          e.stopPropagation()
          close()
        }
        break
    }
  })

  return {
    el,
    input,
    get value() {
      return selected
    },
  }
}
