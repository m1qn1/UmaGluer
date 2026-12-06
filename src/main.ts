import './style.css'
import { h, uid } from './ui/dom.ts'
import { loadCatalog } from './veterans/catalog.ts'
import { mountVeterans } from './veterans/view.ts'

const app = document.querySelector<HTMLDivElement>('#app')!

const importButton = h('button', { type: 'button', class: 'btn-ghost topbar-start', disabled: true }, 'Import from JSON')
const addButton = h('button', { type: 'button', class: 'btn-primary', disabled: true }, '+ Add veteran')
const targetsButton = h('button', { type: 'button', class: 'btn-ghost', disabled: true }, 'Target trainees')
const filterCount = h('span', { class: 'badge', hidden: true })
const filtersButton = h('button', { type: 'button', class: 'btn-ghost', disabled: true }, 'Filters ', filterCount)
const feedbackLink = h(
  'a',
  { class: 'btn-ghost', href: 'https://github.com/m1qn1/UmaGluer/issues', target: '_blank', rel: 'noopener noreferrer' },
  'Report a bug / suggest a feature',
)
const listPane = h('aside', { class: 'list-pane', 'aria-label': 'Veterans' }, h('p', { class: 'empty' }, 'Loading game data…'))
const detailPane = h('section', { class: 'detail-pane', 'aria-label': 'Veteran details' })
const gridPane = h('section', { class: 'grid-pane' }, h('p', { class: 'empty' }, 'Loading game data…'))

const tabs = [
  { label: 'Veterans', panel: h('main', { class: 'layout' }, listPane, detailPane) },
  { label: 'List view', panel: h('main', { class: 'grid-layout' }, gridPane) },
].map(({ label, panel }) => {
  const tab = h('button', { type: 'button', role: 'tab', class: 'tab', id: uid('tab') }, label)
  panel.setAttribute('role', 'tabpanel')
  panel.setAttribute('aria-labelledby', tab.id)
  return { tab, panel }
})

function selectTab(index: number) {
  tabs.forEach(({ tab, panel }, i) => {
    tab.setAttribute('aria-selected', String(i === index))
    tab.tabIndex = i === index ? 0 : -1
    panel.hidden = i !== index
  })
}

tabs.forEach(({ tab }, i) => {
  tab.addEventListener('click', () => selectTab(i))
  // Arrow keys move between tabs, as in other tab lists.
  tab.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = (i + step + tabs.length) % tabs.length
    selectTab(next)
    tabs[next].tab.focus()
  })
})
selectTab(0)

app.replaceChildren(
  h('header', { class: 'topbar' }, importButton, feedbackLink, filtersButton, targetsButton, addButton),
  h('nav', { class: 'tabs', role: 'tablist', 'aria-label': 'Views' }, ...tabs.map((t) => t.tab)),
  ...tabs.map((t) => t.panel),
)

loadCatalog()
  .then((catalog) => {
    const veterans = mountVeterans({ list: listPane, detail: detailPane, grid: gridPane }, catalog, {
      onFiltersChange: (active) => {
        filterCount.textContent = String(active)
        filterCount.hidden = active === 0
        filtersButton.setAttribute('aria-label', active ? `Filters, ${active} active` : 'Filters')
      },
    })
    importButton.disabled = addButton.disabled = targetsButton.disabled = filtersButton.disabled = false
    importButton.addEventListener('click', veterans.openImport)
    filtersButton.addEventListener('click', veterans.openFilters)
    addButton.addEventListener('click', veterans.openForm)
    targetsButton.addEventListener('click', veterans.openTargets)
  })
  .catch((err: unknown) => {
    const message = `Could not load game data: ${err instanceof Error ? err.message : String(err)}`
    listPane.replaceChildren(h('p', { class: 'empty' }, message))
    gridPane.replaceChildren(h('p', { class: 'empty' }, message))
  })
