// Downloads a portrait per character into public/portraits/<characterId>.png, for every
// character in the game data of @m1qn1/uma-core (the data itself is synced in that repo).
// Portraits already there are kept, so this costs 1 request per new character.
//
//   node scripts/sync-portraits.ts
//
// Env:
//   SYNC_USER_AGENT  User-Agent sent to GameTora (default: umagluer)

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Trainee } from '@m1qn1/uma-core/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORTRAIT_DIR = join(ROOT, 'public/portraits')
const TRAINEES = createRequire(import.meta.url).resolve('@m1qn1/uma-core/data/trainees.json')
const BASE = 'https://gametora.com'
const USER_AGENT = process.env.SYNC_USER_AGENT || 'umagluer'

const warnings: string[] = []
const warn = (msg: string) => {
  warnings.push(msg)
  console.warn(`::warning::${msg}`)
}

/** Downloads an image, or returns null when GameTora has none at that URL. */
async function fetchImage(url: string): Promise<Uint8Array | null> {
  let lastError: unknown
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'image/png' },
        signal: AbortSignal.timeout(30_000),
      })
      if (res.status === 404) return null
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
      const type = res.headers.get('content-type') ?? ''
      if (!type.startsWith('image/png')) throw new Error(`Expected a PNG from ${url}, got ${type}`)
      return new Uint8Array(await res.arrayBuffer())
    } catch (err) {
      lastError = err
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 5_000))
    }
  }
  throw lastError
}

async function main() {
  const trainees = JSON.parse(await readFile(TRAINEES, 'utf8')) as Trainee[]
  await mkdir(PORTRAIT_DIR, { recursive: true })
  const have = new Set(await readdir(PORTRAIT_DIR))
  const missing = [...new Set(trainees.map((t) => t.characterId))].filter((id) => !have.has(`${id}.png`))
  let added = 0
  // One at a time, to go easy on GameTora.
  for (const id of missing.sort((a, b) => a - b)) {
    const png = await fetchImage(`${BASE}/images/umamusume/characters/icons/chr_icon_${id}.png`)
    if (!png) {
      warn(`GameTora has no portrait for character ${id}; the app shows a placeholder`)
      continue
    }
    await writeFile(join(PORTRAIT_DIR, `${id}.png`), png)
    added++
  }
  const summary = added ? `Downloaded ${added} portrait(s).` : 'Every character has a portrait; nothing to do.'
  console.log(summary)
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = ['### Portraits', summary, ...warnings.map((w) => `- ⚠️ ${w}`)]
    await writeFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n', { flag: 'a' })
  }
}

main().catch((err) => {
  console.error(`::error::${err instanceof Error ? err.message : err}`)
  process.exit(1)
})
