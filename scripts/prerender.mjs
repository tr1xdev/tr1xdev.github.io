// Static hosting should not turn a slow or disabled script into an empty CV.
import { readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'

await build({
  logLevel: 'error',
  build: { ssr: 'src/prerender.tsx', outDir: 'build/prerender', emptyOutDir: true, copyPublicDir: false },
})
const { render } = await import('../build/prerender/prerender.js')
const shell = await readFile('dist/index.html', 'utf8')
const slot = '<div id="root"></div>'
if (!shell.includes(slot)) throw new Error('Missing root in the Vite output')
// Vite resolves an SSR asset import to /assets/... even with base './'. Keep
// preload and img URLs relative so forks can deploy under a project subpath.
const markup = render().replaceAll('\"/assets/', '\"./assets/')
await writeFile('dist/index.html', shell.replace(slot, () => `<div id="root">${markup}</div>`))
