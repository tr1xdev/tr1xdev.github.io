// Thin, cross-platform adapter around Git. No shell interpolation or network
// access: point it at a complete local checkout, even if its worktree is dirty.
import { execFileSync } from 'node:child_process'
import { closeSync, copyFileSync, mkdirSync, mkdtempSync, openSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [checkout, output, ref = 'HEAD'] = process.argv.slice(2)
if (!checkout || !output || process.argv.length > 5) {
  console.error('Usage: node relief/capture.mjs <checkout> <output-prefix> [ref]')
  process.exit(2)
}

const suffix = process.platform === 'win32' ? '.exe' : ''
const tool = process.env.RELIEF_BIN
  ? resolve(process.env.RELIEF_BIN)
  : fileURLToPath(new URL(`../build/relief/bin/relief${suffix}`, import.meta.url))
const git = (args, out = 'pipe') => execFileSync('git', ['-C', resolve(checkout), '--no-pager', ...args], {
  stdio: ['ignore', out, 'inherit'], windowsHide: true,
})

// Use files rather than buffering a whole repository log in the JS heap. Git
// writes bytes directly, including NUL separators and paths with literal LFs.
function capture(directory, name, args) {
  const fd = openSync(join(directory, name), 'wx')
  try { git(args, fd) } finally { closeSync(fd) }
}

function run() {
  if (git(['rev-parse', '--is-shallow-repository']).toString().trim() !== 'false') {
    throw new Error('A full checkout is required; a shallow log would undercount file changes.')
  }
  // Resolve once: a moving branch must never mix one tree with another log.
  const revision = git(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]).toString().trim()
  const dir = mkdtempSync(join(tmpdir(), 'source-relief-'))
  try {
    capture(dir, 'tree', ['ls-tree', '--full-tree', '-rz', '--name-only', revision])
    capture(dir, 'log', [
      'log', '--no-decorate', '--no-show-signature', '--no-notes', '--no-color', '--no-ext-diff',
      '--no-merges', '--no-renames', '--reverse', '--topo-order', '--name-only', '-z',
      '--format=%x00%H%x00%ct', revision, '--',
    ])
    // Keep argv ASCII even for a checkout in a non-ASCII Windows directory.
    execFileSync(tool, [revision, 'tree', 'log', 'map'], { cwd: dir, stdio: 'inherit' })
    mkdirSync(dirname(resolve(output)), { recursive: true })
    for (const ext of ['svg', 'json']) copyFileSync(join(dir, `map.${ext}`), `${output}.${ext}`)
    console.log(`${revision} -> ${output}.{svg,json}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

try { run() } catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
