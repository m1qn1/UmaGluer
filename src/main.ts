import './style.css'
import { h } from './ui/dom.ts'
import { loadCatalog } from './veterans/catalog.ts'
import { mountVeterans } from './veterans/view.ts'

const app = document.querySelector<HTMLDivElement>('#app')!

const addButton = h('button', { type: 'button', class: 'btn-primary', disabled: true }, '+ Add veteran')
const targetsButton = h('button', { type: 'button', class: 'btn-ghost', disabled: true }, 'Target trainees')
const listPane = h('aside', { class: 'list-pane', 'aria-label': 'Veterans' }, h('p', { class: 'empty' }, 'Loading game data…'))
const detailPane = h('section', { class: 'detail-pane', 'aria-label': 'Veteran details' })

app.replaceChildren(
  h('header', { class: 'topbar' }, targetsButton, addButton),
  h('main', { class: 'layout' }, listPane, detailPane),
)

loadCatalog()
  .then((catalog) => {
    const veterans = mountVeterans(listPane, detailPane, catalog)
    addButton.disabled = targetsButton.disabled = false
    addButton.addEventListener('click', veterans.openForm)
    targetsButton.addEventListener('click', veterans.openTargets)
  })
  .catch((err: unknown) => {
    listPane.replaceChildren(
      h('p', { class: 'empty' }, `Could not load game data: ${err instanceof Error ? err.message : String(err)}`),
    )
  })
