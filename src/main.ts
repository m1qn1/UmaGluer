import './style.css'

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <main>
    <h1>UmaGluer</h1>
    <p>Vite + TypeScript, ready for GitHub Pages.</p>
    <button id="counter" type="button"></button>
  </main>
`

const button = app.querySelector<HTMLButtonElement>('#counter')!
let count = 0
const render = () => (button.textContent = `Clicked ${count} times`)
button.addEventListener('click', () => {
  count++
  render()
})
render()
