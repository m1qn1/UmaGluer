import './style.css'
import { h } from './ui/dom.ts'
import { loadCatalog } from './veterans/catalog.ts'
import { mountVeterans } from './veterans/view.ts'

const app = document.querySelector<HTMLDivElement>('#app')!

const addButton = h('button', { type: 'button', class: 'btn-primary', disabled: true }, '+ Add veteran')
const targetsButton = h('button', { type: 'button', class: 'btn-ghost', disabled: true }, 'Target trainees')
const filterCount = h('span', { class: 'badge', hidden: true })
const filtersButton = h('button', { type: 'button', class: 'btn-ghost', disabled: true }, 'Filters ', filterCount)
const listPane = h('aside', { class: 'list-pane', 'aria-label': 'Veterans' }, h('p', { class: 'empty' }, 'Loading game data…'))
const detailPane = h('section', { class: 'detail-pane', 'aria-label': 'Veteran details' })

app.replaceChildren(
  h('header', { class: 'topbar' }, filtersButton, targetsButton, addButton),
  h('main', { class: 'layout' }, listPane, detailPane),
)

loadCatalog()
  .then((catalog) => {
    const veterans = mountVeterans(listPane, detailPane, catalog, {
      onFiltersChange: (active) => {
        filterCount.textContent = String(active)
        filterCount.hidden = active === 0
        filtersButton.setAttribute('aria-label', active ? `Filters, ${active} active` : 'Filters')
      },
    })
    addButton.disabled = targetsButton.disabled = filtersButton.disabled = false
    filtersButton.addEventListener('click', veterans.openFilters)
    addButton.addEventListener('click', veterans.openForm)
    targetsButton.addEventListener('click', veterans.openTargets)
  })
  .catch((err: unknown) => {
    listPane.replaceChildren(
      h('p', { class: 'empty' }, `Could not load game data: ${err instanceof Error ? err.message : String(err)}`),
    )
  })
