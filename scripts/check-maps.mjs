// Validate generated products without executing the native tool or downloading
// project histories. Give a prefix to check a locally generated pair instead.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sha = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const sum = (ns) => ns.reduce((a, b) => a + b, 0)
const prefixes = process.argv.length > 2 ? process.argv.slice(2) : ['src/relief/maps/floe', 'src/relief/maps/aero']
for (const prefix of prefixes) {
  const map = JSON.parse(readFileSync(`${prefix}.json`, 'utf8'))
  const svg = readFileSync(`${prefix}.svg`, 'utf8')
  assert.equal(map.version, 1)
  assert.match(map.revision, sha)
  assert.ok(map.tracked >= map.files.length && map.files.length > 0 && map.files.length <= 16)
  assert.ok(map.earliest <= map.latest)
  assert.ok(svg.includes(`viewBox="0 0 ${map.width} ${map.height}"`))
  assert.equal(sum(map.windows.map((w) => w.size)), map.commits)
  assert.equal(map.windows.length, Math.min(24, map.commits))
  for (const w of map.windows) {
    assert.match(w.end, sha)
    assert.ok(Math.abs(w.size - map.commits / map.windows.length) < 1)
  }
  assert.equal(new Set(map.files.map((f) => f.path)).size, map.files.length)
  let previous = map.commits
  for (const f of map.files) {
    assert.ok(f.touches > 0 && f.touches <= previous)
    previous = f.touches
    assert.equal(f.bins.length, map.windows.length)
    assert.equal(sum(f.bins), f.touches)
    assert.ok(f.bins.every((n, i) => Number.isInteger(n) && n >= 0 && n <= map.windows[i].size))
    assert.match(f.curve, /^M[0-9 CS]+$/)
    assert.ok(svg.includes(`d="${f.curve}"`), `${f.path} curve is missing from ${prefix}.svg`)
    assert.ok(f.peak[0] > 0 && f.peak[0] < map.width && f.peak[1] > 0 && f.peak[1] < map.height)
    // M gives the start, C has two handles, then each S has one handle.
    // Skip both padded columns; never count an off-curve handle as a knot.
    const points = f.curve.match(/\d+ \d+/g)
    const knots = points.filter((_, i) => i === 0 || (i >= 3 && i % 2 === 1))
    assert.equal(knots.length, f.bins.length + 4)
    const firstMax = f.bins.indexOf(Math.max(...f.bins))
    assert.equal(knots[firstMax + 2], f.peak.join(' '), `${f.path}: marker differs from inspector`)
    let limit = f.touches
    for (const pair of f.related) {
      assert.notEqual(pair.path, f.path)
      assert.ok(pair.together > 0 && pair.together <= Math.min(limit, pair.touches))
      limit = pair.together
    }
  }
  console.log(`${prefix}: ${map.commits} commits, ${map.tracked} paths, ${map.files.length} verified curves`)
}
