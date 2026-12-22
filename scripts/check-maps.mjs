// Validate both checked-in reports (or a CLI output prefix) without fetching
// any project history. Verify the same geometry and counts used by the browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sha = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const sum = (ns) => ns.reduce((a, b) => a + b, 0)
const prefixes = process.argv.length > 2 ? process.argv.slice(2) : ['src/relief/maps/floe', 'src/relief/maps/aero']
for (const prefix of prefixes) {
  const map = JSON.parse(readFileSync(`${prefix}.json`, 'utf8'))
  const svg = readFileSync(`${prefix}.svg`, 'utf8')
  assert.equal(map.version, 2)
  assert.match(map.revision, sha)
  assert.ok(map.tracked >= map.files.length && map.files.length > 0 && map.files.length <= 16)
  assert.ok(map.earliest <= map.latest)
  assert.ok(svg.includes(`viewBox="0 0 ${map.width} ${map.height}"`))
  assert.ok(svg.includes(`data-revision="${map.revision}"`))
  assert.equal((svg.match(/<path id="c\d+" d="M/g) || []).length, 40)
  assert.equal(sum(map.windows.map((w) => w.size)), map.commits)
  assert.equal(map.windows.length, Math.min(24, map.commits))
  for (const w of map.windows) {
    assert.match(w.end, sha)
    assert.ok(Math.abs(w.size - map.commits / map.windows.length) < 1)
  }
  const paths = new Map(map.files.map((f) => [f.path, f]))
  assert.equal(paths.size, map.files.length)
  let previous = map.commits
  for (const f of map.files) {
    assert.ok(f.touches > 0 && f.touches <= previous)
    previous = f.touches
    assert.equal(f.bins.length, map.windows.length)
    assert.equal(sum(f.bins), f.touches)
    assert.equal(f.points.length, f.bins.length)
    assert.equal(f.examples.length, f.bins.length)
    let lastX = 0
    for (const [i, n] of f.bins.entries()) {
      assert.ok(Number.isInteger(n) && n >= 0 && n <= map.windows[i].size)
      const [x, y] = f.points[i]
      assert.ok(Number.isInteger(x) && x > lastX && x < map.width)
      assert.ok(Number.isInteger(y) && y > 0 && y < map.height)
      lastX = x
      if (n === 0) assert.equal(f.examples[i], null)
      else assert.match(f.examples[i], sha)
      if (n === map.windows[i].size) assert.equal(f.examples[i], map.windows[i].end)
    }
    let limit = f.touches
    for (const pair of f.related) {
      assert.notEqual(pair.path, f.path)
      assert.ok(pair.together > 0 && pair.together <= Math.min(limit, pair.touches))
      limit = pair.together
    }
    assert.ok(Number.isInteger(f.focused) && f.focused >= 0 && f.focused <= f.touches)
    assert.ok(f.review.length <= 3 && new Set(f.review.map((p) => p.path)).size === f.review.length)
    let best = 1
    for (const pair of f.review) {
      assert.notEqual(pair.path, f.path)
      assert.match(pair.evidence, sha)
      assert.ok(pair.together >= 3 && pair.together <= Math.min(f.focused, pair.touches))
      if (paths.has(pair.path)) assert.equal(pair.touches, paths.get(pair.path).focused)
      const either = f.focused + pair.touches - pair.together
      const score = pair.together / either
      assert.ok(either <= map.commits && score <= best)
      best = score
    }
  }
  console.log(`${prefix}: ${map.commits} commits, ${map.tracked} paths, ${map.files.length * map.windows.length} verified samples`)
}
