// Small round character portraits, downloaded by scripts/sync-gametora.ts into public/portraits/.

import { h } from './dom.ts'

export type PortraitSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

/**
 * The portrait of a character (Trainee.characterId). Decorative: it always sits next to the
 * name, so it has no alt text. A missing image (unknown character, or one not synced yet)
 * leaves an empty circle of the same size, so layouts don't shift.
 */
export function portrait(characterId: number | undefined, size: PortraitSize = 'sm') {
  const el = h('span', { class: `portrait portrait-${size}`, 'aria-hidden': 'true' })
  if (characterId === undefined) return el
  const img = h('img', {
    src: `${import.meta.env.BASE_URL}portraits/${characterId}.png`,
    alt: '',
    loading: 'lazy',
    decoding: 'async',
    draggable: 'false',
    onerror: () => img.remove(),
  })
  el.append(img)
  return el
}
