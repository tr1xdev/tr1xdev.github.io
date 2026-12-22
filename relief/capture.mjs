// Thin, cross-platform adapter around Git. No shell interpolation or network
// access: point it at a complete local checkout, even if its worktree is dirty.
import { execFileSync } from 'node:child_process'
import { closeSync, mkdirSync, mkdtempSync, openSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [first, second, ref = 'HEAD'] = process.argv.slice(2)
const review = first === '--review'
const checkout = review ? second : first
if (!first || !second || process.argv.length > 5 || (review && ref !== 'HEAD')) {
  console.error('Usage: node relief/capture.mjs <checkout> <output-prefix> [ref]')
  console.error('       node relief/capture.mjs --review <checkout> [HEAD]')
  process.exit(2)
}

const suffix = process.platform === 'win32' ? '.exe' : ''
const tool = process.env.RELIEF_BIN
  ? resolve(process.env.RELIEF_BIN)
  : fileURLToPath(new URL(`../build/relief/bin/relief${suffix}`, import.meta.url))
const git = (args, out = 'pipe') => execFileSync('git', ['-C', resolve(checkout), '--no-pager', ...args], {
  env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1' },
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
    if (review) {
      // Compare the index to the same pinned HEAD used for history. A rename
      // stages both names; unstaged worktree changes are not review inputs.
      capture(dir, 'staged', [
        'diff', '--cached', '--no-renames', '--no-ext-diff', '--no-textconv', '--no-relative',
        '--ignore-submodules=none', '--name-only', '-z', revision, '--',
      ])
      if (!statSync(join(dir, 'staged')).size) {
        console.log('Nothing staged.')
        return
      }
    }
    capture(dir, 'tree', ['ls-tree', '--full-tree', '-rz', '--name-only', revision])
    capture(dir, 'log', [
      'log', '--no-decorate', '--no-show-signature', '--no-notes', '--no-color', '--no-ext-diff',
      '--no-merges', '--no-renames', '--no-relative', '--reverse', '--topo-order', '--name-only', '-z',
      '--format=%x00%H%x00%ct', revision, '--',
    ])
    if (review) {
      execFileSync(tool, ['--review', 'tree', 'log', 'staged'], { cwd: dir, stdio: 'inherit' })
      return
    }
    // Let the native writer stage and publish both files at their final
    // destination. A second pair of independent copies would bypass rollback.
    const output = second
    const prefix = resolve(output)
    mkdirSync(dirname(prefix), { recursive: true })
    execFileSync(tool, [revision, 'tree', 'log', prefix], { cwd: dir, stdio: 'inherit' })
    console.log(`${revision} -> ${output}.{svg,json}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

try { run() } catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
