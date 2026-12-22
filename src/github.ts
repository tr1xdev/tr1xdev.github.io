import { projects } from './data/profile'

// Public GitHub Linguist byte counts, captured on the date below. This scope
// deliberately excludes the portfolio and the profile README. One organization
// repository belongs here even though it is not listed by /users/:id/repos.
export type Languages = Record<string, number>
export const snapshot = {
  date: '2026-12-22',
  repos: {
    [projects.floe.slug]: { Rust: 766685, Python: 45628, Shell: 14100 },
    [projects.aero.slug]: { TypeScript: 626024, Go: 195374, CSS: 5776, Makefile: 4475, HTML: 1767, JavaScript: 1742, Dockerfile: 1296 },
    'tr1xdev/go-shortener': { TypeScript: 21365, Go: 9282, Makefile: 1323, Dockerfile: 694, JavaScript: 591, HTML: 364, CSS: 23 },
    'tr1xdev/Reactive': { 'C++': 49600 },
  } satisfies Record<string, Languages>,
}

const colors = ['#ff733e', '#f7cc96', '#a8ada5', '#7d8d9a', '#656060']

export function languageMix(repos: Languages[]) {
  const bytes = new Map<string, number>()
  let total = 0
  for (const repo of repos) for (const [name, n] of Object.entries(repo)) {
    bytes.set(name, (bytes.get(name) ?? 0) + n)
    total += n
  }
  if (!total) return []
  const entries = [...bytes.entries()].sort((a, b) => b[1] - a[1])
  const rows = entries.slice(0, 4)
  const rest = entries.slice(4).reduce((n, [, value]) => n + value, 0)
  if (rest) rows.push(['Other', rest])
  return rows.map(([name, n], i) => ({ name, share: n / total, color: colors[i] }))
}

// Refresh explicitly, never on page load. An incomplete response must not
// silently shrink the denominator or replace a complete local snapshot.
export async function refreshLanguages() {
  const signal = AbortSignal.timeout(8000)
  const responses = await Promise.all(Object.keys(snapshot.repos).map(async (slug) => {
    const response = await fetch(`https://api.github.com/repos/${slug}/languages`, { signal })
    if (!response.ok) throw new Error('GitHub data unavailable')
    const data = await response.json()
    if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length ||
        !Object.values(data).every((n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0)) {
      throw new Error('Invalid language totals')
    }
    return data as Languages
  }))
  const rows = languageMix(responses)
  if (!rows.length) throw new Error('No language data')
  return rows
}
