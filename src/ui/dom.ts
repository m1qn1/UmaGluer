// Tiny DOM helpers for building UI without a framework.

type Child = Node | string | number | null | undefined | false
type Attrs = Record<string, unknown>

/**
 * Creates an element. `on*` function attributes become event listeners, `class` sets the
 * class name, `true` sets a boolean attribute, and `false`/`null`/`undefined` are skipped.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2), value as EventListener)
    } else if (key === 'class') {
      el.className = String(value)
    } else {
      el.setAttribute(key, value === true ? '' : String(value))
    }
  }
  for (const child of children) {
    if (child == null || child === false) continue
    el.append(typeof child === 'number' ? String(child) : child)
  }
  return el
}

let counter = 0

/** A document-unique id with the given prefix. */
export const uid = (prefix: string) => `${prefix}-${++counter}`
