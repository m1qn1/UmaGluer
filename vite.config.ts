import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset paths, so the build works at https://<user>.github.io/<any-repo-name>/
  base: './',
  // Pre-bundling would move the module away from its .wasm file (it is fetched next to it).
  optimizeDeps: { exclude: ['@m1qn1/uma-core'] },
})
