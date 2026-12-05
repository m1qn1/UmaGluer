// Veteran list (left) and details of the selected veteran (right).

import { h } from '../ui/dom.ts'
import { starDisplay } from '../ui/stars.ts'
import { type Catalog, traineeText, whiteSparkName } from './catalog.ts'
import { openVeteranForm } from './form.ts'
import {
  blueLabel,
  loadVeterans,
  type ParentVeteran,
  pinkLabel,
  saveVeterans,
  type Stars,
  type Veteran,
} from './model.ts'

export function mountVeterans(listPane: HTMLElement, detailPane: HTMLElement, catalog: Catalog) {
  let veterans = loadVeterans()
  let selectedId: string | null = veterans[0]?.id ?? null
  let saveFailed = false

  function update(next: Veteran[], select: string | null) {
    veterans = next
    selectedId = select
    saveFailed = !saveVeterans(veterans)
    render()
  }

  function render() {
    renderList()
    renderDetail()
  }

  function renderList() {
    const notice = saveFailed
      ? h('p', { class: 'notice', role: 'status' }, "This browser blocked saving, so veterans will be lost on reload.")
      : null
    if (!veterans.length) {
      listPane.replaceChildren(
        h('p', { class: 'empty' }, 'No veterans yet. Use “Add veteran” to create one.'),
        notice ?? '',
      )
      return
    }
    listPane.replaceChildren(
      h(
        'ul',
        { class: 'vet-list' },
        ...veterans.map((v) => {
          const t = traineeText(catalog, v.traineeId)
          return h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: 'vet-item',
                'aria-current': v.id === selectedId ? 'true' : null,
                onclick: () => {
                  selectedId = v.id
                  render()
                },
              },
              h('span', { class: 'vet-name' }, t.name),
              h('span', { class: 'vet-title' }, t.title),
              h(
                'span',
                { class: 'vet-chips' },
                miniChip('blue', blueLabel(v.blue.type), v.blue.stars),
                miniChip('pink', pinkLabel(v.pink.type), v.pink.stars),
              ),
            ),
          )
        }),
      ),
      notice ?? '',
    )
  }

  function renderDetail() {
    const v = veterans.find((x) => x.id === selectedId)
    if (!v) {
      detailPane.replaceChildren(
        h('p', { class: 'empty' }, veterans.length ? 'Select a veteran to see its sparks.' : ''),
      )
      return
    }
    const t = traineeText(catalog, v.traineeId)
    detailPane.replaceChildren(
      h(
        'article',
        { class: 'vet-detail' },
        h(
          'header',
          { class: 'detail-header' },
          h('div', {}, h('h2', {}, t.name), h('p', { class: 'muted' }, t.title)),
          h(
            'button',
            {
              type: 'button',
              class: 'btn-danger',
              onclick: () => {
                if (!confirm(`Delete ${t.name} ${t.title}?`)) return
                const rest = veterans.filter((x) => x.id !== v.id)
                update(rest, rest[0]?.id ?? null)
              },
            },
            'Delete',
          ),
        ),
        h('h3', {}, 'Sparks'),
        h(
          'ul',
          { class: 'sparks' },
          ...coreSparks(v),
          ...v.white.map((w) =>
            sparkChip(
              'white',
              'White',
              whiteSparkName(catalog, w),
              w.stars,
              w.kind === 'race'
                ? h('span', { class: 'badge badge-muted' }, 'G1 race')
                : w.mainParent
                  ? h('span', { class: 'badge' }, 'Main parent')
                  : null,
            ),
          ),
        ),
        v.white.length ? null : h('p', { class: 'muted small' }, 'No white sparks.'),
        h('h3', {}, 'Parents'),
        h('div', { class: 'parent-grid' }, ...v.parents.map((p, i) => parentCard(p, i + 1))),
      ),
    )
  }

  function coreSparks(p: ParentVeteran) {
    return [
      sparkChip('green', 'Green', traineeText(catalog, p.traineeId).green, p.greenStars),
      sparkChip('blue', 'Blue', blueLabel(p.blue.type), p.blue.stars),
      sparkChip('pink', 'Pink', pinkLabel(p.pink.type), p.pink.stars),
    ]
  }

  function parentCard(p: ParentVeteran | null, n: number) {
    if (!p) {
      return h('section', { class: 'parent-card' }, h('h4', {}, `Parent ${n}`), h('p', { class: 'muted small' }, 'Not set'))
    }
    const t = traineeText(catalog, p.traineeId)
    return h(
      'section',
      { class: 'parent-card' },
      h('h4', {}, `Parent ${n}`),
      h('p', { class: 'parent-name' }, t.name, ' ', h('span', { class: 'muted' }, t.title)),
      h('ul', { class: 'sparks' }, ...coreSparks(p)),
    )
  }

  render()
  return {
    openForm: () => openVeteranForm(catalog, (v) => update([...veterans, v], v.id)),
  }
}

function sparkChip(color: string, kind: string, name: string, stars: Stars, extra: Node | null = null) {
  return h(
    'li',
    { class: `spark spark-${color}` },
    h('span', { class: 'spark-kind' }, kind),
    h('span', { class: 'spark-name' }, name),
    starDisplay(stars),
    extra,
  )
}

function miniChip(color: string, name: string, stars: Stars) {
  return h('span', { class: `mini-chip spark-${color}` }, `${name} ${stars}★`)
}
