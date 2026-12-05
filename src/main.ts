import './style.css'
import { loadG1Races, loadMeta, loadReleasedTrainees, loadSkills } from './data/index.ts'

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <main>
    <h1>UmaGluer</h1>
    <p id="data-status">Loading global data…</p>
  </main>
`

const status = app.querySelector<HTMLParagraphElement>('#data-status')!

Promise.all([loadMeta(), loadReleasedTrainees(), loadSkills(), loadG1Races()])
  .then(([meta, trainees, skills, races]) => {
    const synced = new Date(meta.syncedAt).toLocaleDateString()
    status.textContent =
      `${trainees.length} trainees, ${skills.length} skills, ${races.length} G1 races ` +
      `(global server, from ${meta.source}, updated ${synced}).`
  })
  .catch((err: unknown) => {
    status.textContent = `Could not load game data: ${err instanceof Error ? err.message : err}`
  })
