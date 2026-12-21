// "Import from JSON" modal: pick an umadump export, then see what was added.

import { h, uid } from '../ui/dom.ts'
import type { Catalog } from './catalog.ts'
import type { ImportedVeteran } from './model.ts'

export interface ImportOutcome {
  added: number
  updated: number
}

export function openImportDialog(catalog: Catalog, onImport: (veterans: ImportedVeteran[]) => ImportOutcome): void {
  const titleId = uid('dialog-title')
  const dialog = h('dialog', { class: 'modal modal-narrow', 'aria-labelledby': titleId })
  const file = h('input', { type: 'file', id: uid('import-file'), accept: '.json,application/json', required: true })
  const error = h('p', { class: 'form-error', role: 'alert' })
  const submitButton = h('button', { type: 'submit', class: 'btn-primary' }, 'Import')
  const close = () => dialog.close()

  const body = h(
    'div',
    { class: 'modal-body' },
    h(
      'p',
      { class: 'hint' },
      'Attach the veteran list exported by umadump: trained_chara_data.json from Werseter/umadump, ' +
        'or data.json from rockisch/umadump. Every veteran in it is added with its parents, sparks ' +
        'and G1 wins. Veterans imported before are updated instead of added twice.',
    ),
    h('div', { class: 'trainee-fields' }, h('label', { class: 'field-label', for: file.id }, 'umadump JSON file'), file),
  )
  const footer = h(
    'footer',
    { class: 'modal-footer' },
    error,
    h('button', { type: 'button', class: 'btn-ghost', onclick: close }, 'Cancel'),
    submitButton,
  )

  async function submit(e: SubmitEvent) {
    e.preventDefault()
    const picked = file.files?.[0]
    if (!picked) return
    error.textContent = ''
    submitButton.disabled = true
    try {
      let json: unknown
      try {
        json = JSON.parse(await picked.text())
      } catch {
        throw new Error(`${picked.name} is not a valid JSON file.`)
      }
      // Werseter/umadump's trained_chara_data.json or rockisch/umadump's data.json.
      const result = catalog.core.readUmadump(json)
      if (!result.veterans.length) throw new Error('No veterans could be read from this file.')
      showResult(picked.name, onImport(result.veterans), result.skipped)
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : String(err)
      submitButton.disabled = false
    }
  }

  function showResult(fileName: string, outcome: ImportOutcome, skipped: string[]) {
    const parts = [
      outcome.added && `${outcome.added} new veteran${outcome.added === 1 ? '' : 's'} added`,
      outcome.updated && `${outcome.updated} already in the list updated`,
    ].filter(Boolean)
    body.replaceChildren(
      h('p', { role: 'status' }, `Imported ${fileName}: ${parts.join(', ')}.`),
      skipped.length
        ? h(
            'div',
            {},
            h('p', { class: 'muted small' }, `${skipped.length} record${skipped.length === 1 ? ' was' : 's were'} skipped:`),
            h('ul', { class: 'small' }, ...skipped.map((s) => h('li', {}, s))),
          )
        : '',
    )
    const done = h('button', { type: 'button', class: 'btn-primary', onclick: close }, 'Done')
    footer.replaceChildren(done)
    done.focus()
  }

  dialog.append(
    h(
      'form',
      { class: 'modal-form', onsubmit: submit },
      h(
        'header',
        { class: 'modal-header' },
        h('h2', { id: titleId }, 'Import from umadump'),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: close }, '×'),
      ),
      body,
      footer,
    ),
  )
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
  file.focus()
}
