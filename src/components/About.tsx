import { useEffect, useState } from 'react'
import { profile, skills } from '../data/profile'
import { languageMix, refreshLanguages, snapshot } from '../github'
import { Icon } from './Icons'

/** Keep the clock client-side so a static build never serves a stale time. */
function Location() {
  const [clock, setClock] = useState('')
  useEffect(() => {
    if (!profile.timezone) return
    let formatter: Intl.DateTimeFormat
    try {
      formatter = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: profile.timezone })
    } catch { return }
    const update = () => setClock(formatter.format(new Date()))
    update()
    const id = window.setInterval(update, 15000)
    return () => window.clearInterval(id)
  }, [])
  if (!profile.location && !clock) return null
  return (
    <p className="location flex flex-wrap items-center gap-x-2">
      <Icon name="pin" size={16} /> {profile.location}
      {clock && <span>{profile.location && '· '}{clock} local time</span>}
    </p>
  )
}

function Languages() {
  const [rows, setRows] = useState(() => languageMix(Object.values(snapshot.repos)))
  const [state, setState] = useState<'snapshot' | 'refreshing' | 'fresh' | 'failed'>('snapshot')
  const refresh = async () => {
    setState('refreshing')
    try {
      setRows(await refreshLanguages())
      setState('fresh')
    } catch {
      setState('failed')
    }
  }
  return (
    <details id="github" className="language-mix">
      <summary>Code by language <Icon name="plus" size={18} /></summary>
      <div className="lang-bar" aria-hidden="true">
        {rows.map((r) => <span key={r.name} style={{ flex: r.share, backgroundColor: r.color }} />)}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {rows.map((r) => <li key={r.name}><i style={{ backgroundColor: r.color }} />{r.name} {(100 * r.share).toFixed(1)}%</li>)}
      </ul>
      <p>Bytes reported by GitHub Linguist for Floe, Aerogram, go-shortener and Reactive. The same four repositories are used on refresh.</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span role="status">{state === 'fresh' ? 'Updated from GitHub' : state === 'refreshing' ? 'Checking GitHub…' : `${state === 'failed' ? 'Offline or rate limited. ' : ''}Snapshot · ${snapshot.date}`}</span>
        {state !== 'fresh' && <button type="button" className="text-link js-only" disabled={state === 'refreshing'} onClick={refresh}>Refresh from GitHub</button>}
      </div>
    </details>
  )
}

export function About() {
  return (
    <section className="section wrap about" id="about" aria-labelledby="about-title">
      <div>
        <h2 id="about-title">About me</h2>
        <p className="statement">{profile.about}</p>
        <p className="body-copy" id="process">{profile.process}</p>
        <Location />
        <button type="button" className="text-link print-profile js-only" onClick={() => window.print()}>
          Print or save as PDF <Icon name="download" size={16} />
        </button>
      </div>
      <div id="stack">
        <h3 className="sr-only">Stack</h3>
        <dl>{skills.map((s) => <div className="skill" key={s.label}><dt>{s.label}</dt><dd>{s.tools}</dd></div>)}</dl>
        <Languages />
      </div>
    </section>
  )
}
