// Run the public CLI against real binary Git records in an isolated directory.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'relief-cli-'))
const prefix = join(dir, 'карта 1')
const svg = `${prefix}.svg`, json = `${prefix}.json`, stage = `${prefix}.relief-tmp`
const tip = 'a'.repeat(40)
function run(revision, status) {
  const result = spawnSync(process.argv[2], [revision, 'tree', 'log', prefix], { cwd: dir, encoding: 'utf8' })
  assert.ifError(result.error)
  assert.equal(result.status, status, result.stderr)
}

function review(paths, status = 0) {
  writeFileSync(join(dir, 'staged'), paths)
  const result = spawnSync(process.argv[2], ['--review', 'tree', 'log', 'staged'], {
    cwd: dir, encoding: 'utf8',
  })
  assert.ifError(result.error)
  assert.equal(result.status, status, result.stderr)
  return result.stdout.replaceAll('\r\n', '\n')
}

try {
  writeFileSync(join(dir, 'tree'), 'file\0')
  writeFileSync(join(dir, 'log'), `\0${tip}\0${123}\0\nfile\0`)
  run(tip, 0)
  const image = readFileSync(svg), report = readFileSync(json)
  assert.ok(image.length > 0)
  assert.equal(JSON.parse(report).revision, tip)
  run('bad-ref', 1)
  assert.deepEqual(readFileSync(svg), image)
  assert.deepEqual(readFileSync(json), report)
  assert.ok(!existsSync(stage))

  // A directory blocks just the second rename. Use distinct old content so
  // a missing rollback cannot pass by regenerating an identical drawing.
  rmSync(json)
  mkdirSync(json)
  writeFileSync(svg, 'previous')
  run(tip, 1)
  assert.equal(readFileSync(svg, 'utf8'), 'previous')
  rmSync(svg)
  run(tip, 1)
  assert.ok(!existsSync(svg) && !existsSync(stage))
  rmSync(json, { recursive: true })
  run(tip, 0)
  run('b'.repeat(40), 0)
  assert.equal(JSON.parse(readFileSync(json)).revision, 'b'.repeat(40))

  mkdirSync(stage)
  writeFileSync(join(stage, 'previous.svg'), 'keep')
  run(tip, 1)
  assert.equal(readFileSync(join(stage, 'previous.svg'), 'utf8'), 'keep')

  // Paths are raw Git bytes, not line-oriented text or terminal commands.
  const anchor = 'file\nwith tab\t', other = 'test\x1b"\\'
  const names = `${anchor}\0${other}\0`
  writeFileSync(join(dir, 'tree'), names)
  writeFileSync(join(dir, 'log'), ['1', '2', 'A'].map(c => `\0${c.repeat(40)}\0${123}\0\n${names}`).join(''))
  const checks = review(`${anchor}\0new\0`)
  assert.equal(checks, review(`new\0${anchor}\0`))
  assert.ok(checks.includes('2 staged, 1 without history'))
  assert.ok(checks.includes('[ ] "test\\x1b\\"\\\\"'))
  assert.ok(checks.includes('with "file\\nwith tab\\t" | Jaccard: 3/3'))
  assert.ok(checks.includes(`git show ${tip}`))
  assert.equal(review(''), 'Nothing staged.\n')
  assert.ok(!review(names).includes('[ ]'))
  assert.ok(review('new\0').includes('No other paths'))
  review('unterminated', 1)
  review('\0', 1)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
