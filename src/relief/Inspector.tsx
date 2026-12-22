import { useState } from 'react'
import { Icon } from '../components/Icons'
import { Modal } from '../components/Modal'
import { projects, projectIds, repoUrl, reliefSource } from '../data/profile'
import { mapHash, maps, peak, sourceFile } from './maps'
import type { Probe, Selection } from './maps'
import { Terrain } from './Terrain'
import { Matrix } from './Matrix'

const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

type Pick = { selection: Selection; onSelect: (next: Selection) => void }

function Share() {
  const [result, setResult] = useState<'idle' | 'done' | 'manual'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      setResult('done')
    } catch {
      setResult('manual')
    }
  }
  return (
    <div className="share-map">
      <button type="button" className="micro-link" aria-label={result === 'done' ? 'Copied' : 'Copy link to map'}
        title="Copy map link" onClick={copy}>
        <Icon name={result === 'done' ? 'check' : 'link'} /><span>{result === 'done' ? 'Copied' : 'Copy link'}</span>
      </button>
      <span role="status" className="sr-only">{result === 'done' ? 'Link copied' : ''}</span>
      {result === 'manual' && <input readOnly aria-label="Select and copy map link" ref={(el) => { el?.select() }}
        value={location.href} onBlur={() => setResult('idle')} />}
    </div>
  )
}

// All controls, including the slider and the native file picker, navigate one
// selection. In particular a group end is NOT necessarily an edit to this file.
function Timeline({ selection, onSelect }: Pick) {
  const { id, rank, bin } = selection
  const report = maps[id]
  const file = report.files[rank]
  const { bins } = file
  const highest = Math.max(...bins)
  const active = bin ?? peak(file)
  const { size } = report.windows[active]
  const example = file.examples[active]
  const start = report.windows.slice(0, active).reduce((n, w) => n + w.size, 0) + 1
  const label = `Commits ${start} to ${start + size - 1}: ${bins[active]} of ${size} touch this file`
  return (
    <div className="windows">
      <div className="window-label">
        <span>Commits {start}–{start + size - 1}</span><b>{bins[active]} of {size} touch this file</b>
      </div>
      <div className="bars">
        {bins.map((value, i) => (
          <span key={i} className={i === active ? 'current' : ''}>
            <i style={{ height: `${100 * value / highest}%` }} />
          </span>
        ))}
        <input type="range" aria-label="Commit window" aria-valuetext={label} value={active} min={0} max={bins.length - 1}
          onChange={(event) => onSelect({ ...selection, bin: event.currentTarget.valueAsNumber })} />
      </div>
      <div className="window-actions">
        {example ? (
          <a className="micro-link" href={`${repoUrl(projects[id].slug)}/commit/${example}`} target="_blank" rel="noreferrer">
            View change · {example.slice(0, 7)} <Icon name="upRight" size={13} />
          </a>
        ) : <span>No edits in this group</span>}
        <button type="button" className="micro-link" onClick={() => onSelect({ ...selection, bin: undefined })}>Jump to peak</button>
      </div>
    </div>
  )
}

function Companions({ selection, onSelect }: Pick) {
  const { id, rank, review = false } = selection
  const item = maps[id].files[rank]
  const pairs = review ? item.review : item.related
  return (
    <div className="companions">
      <div role="group" aria-label="Co-change analysis" className="pair-switch">
        <button type="button" aria-pressed={!review} onClick={() => onSelect({ ...selection, review: false })}>Changed together</button>
        <button type="button" aria-pressed={review} onClick={() => onSelect({ ...selection, review: true })}>Review hints</button>
      </div>
      {review ? <p>Only commits with ≤10 paths. Ranked by edits to both files divided by edits to either. At least 3 shared edits.</p>
        : <p>How often did another file change in the same commit?</p>}
      <ul>
        {pairs.map((pair) => {
          const other = maps[id].files.findIndex((f) => f.path === pair.path)
          const commit = 'evidence' in pair && typeof pair.evidence === 'string' ? pair.evidence : null
          return (
            <li key={pair.path}>
              <a className="related-file" href={sourceFile(id, pair.path)} target="_blank" rel="noreferrer">
                <span>{pair.path} <Icon name="upRight" size={12} /></span>
                <b>{pair.together}{review && ` / ${item.focused + pair.touches - pair.together}`}</b>
              </a>
              {other !== -1 && (
                <button type="button" aria-label={`Inspect ${pair.path}`} title="Inspect this file"
                  onClick={() => onSelect({ id, rank: other, review })}><Icon name="right" size={16} /></button>
              )}
              {commit && <a className="micro-link evidence" href={`${repoUrl(projects[id].slug)}/commit/${commit}`} target="_blank" rel="noreferrer">
                Shared change · {commit.slice(0, 7)} <Icon name="upRight" size={12} />
              </a>}
            </li>
          )
        })}
      </ul>
      {!pairs.length && <p>{review ? 'No pair meets this threshold. Try Changed together.' : 'No other tracked files changed in these commits.'}</p>}
    </div>
  )
}

export function Inspector({ selection, onSelect, onDismiss }: Pick & { onDismiss: () => void }) {
  const { id, rank, review } = selection
  const [matrix, setMatrix] = useState(false)
  const report = maps[id]
  const project = projects[id]
  const item = report.files[rank]
  const bin = selection.bin ?? peak(item)
  const probe = (next: Probe) => onSelect({ id, review, ...next })
  const step = (delta: number) => probe({ rank: (rank + delta + report.files.length) % report.files.length })
  return (
    <Modal titleId="relief-title" className="inspector" onDismiss={onDismiss}>
      <header className="inspector-top">
        <h2 id="relief-title"><Icon name="layers" size={22} /> Source Relief</h2>
        <Share key={mapHash(selection)} />
        <a className="micro-link save-map" download={`${id}-relief.svg`} href={report.image} aria-label="Download SVG map" title="Download SVG map">
          <Icon name="download" /><span>SVG</span>
        </a>
        <button type="button" className="icon-button" data-initial-focus aria-label="Close map" onClick={onDismiss}><Icon name="close" size={21} /></button>
      </header>
      <div className="inspector-grid">
        <div className="inspect-view">
          <div className="view-controls">
            <div className="repo-switch" role="group" aria-label="Repository">
              {projectIds.map((key) => (
                <button key={key} type="button" aria-pressed={key === id} onClick={() => onSelect({ id: key, rank: 0, review })}>{projects[key].name}</button>
              ))}
            </div>
            <button type="button" className="text-link view-toggle" onClick={() => setMatrix(!matrix)}>
              <Icon name={matrix ? 'layers' : 'grid'} size={16} />{matrix ? 'Show terrain' : 'Show grid'}
            </button>
          </div>
          {matrix ? <Matrix report={report} rank={rank} bin={bin} onProbe={probe} />
            : <Terrain id={id} rank={rank} bin={bin} inspect onProbe={probe} />}
          <div className="inspect-range">
            <span>{date.format(report.earliest * 1000)}</span><span>{report.windows.length} groups <Icon name="right" size={14} /></span><span>{date.format(report.latest * 1000)}</span>
          </div>
          <p className="map-method">{matrix
            ? 'Each row is a file, each column a group of commits. Select a cell or use the arrow keys to see exact counts.'
            : 'Higher contours mean more changes nearby. The line traces one file across groups of commits, not days. Switch to the grid for exact values.'}</p>
        </div>
        <div className="inspect-data">
          <div className="rank-row">
            <label htmlFor="map-rank">File {rank + 1} of {report.files.length} · by commits</label>
            <button type="button" className="icon-button" onClick={() => step(-1)} aria-label="Previous file"><Icon name="left" /></button>
            <button type="button" className="icon-button" onClick={() => step(1)} aria-label="Next file"><Icon name="right" /></button>
          </div>
          <div className="file-select">
            <select id="map-rank" value={rank} onChange={(event) => probe({ rank: Number(event.target.value) })}>
              {report.files.map((file, i) => <option key={file.path} value={i}>{file.path}</option>)}
            </select>
            <span>{item.path}</span><Icon name="chevron" />
          </div>
          <div className="file-overview">
            <div className="file-count" aria-live="polite"><strong>{item.touches}</strong> / {report.commits} commits</div>
            <a href={sourceFile(id, item.path)} className="micro-link" target="_blank" rel="noreferrer">Open file at {report.revision.slice(0, 7)} <Icon name="upRight" size={13} /></a>
          </div>
          <Timeline selection={selection} onSelect={onSelect} />
          <Companions selection={selection} onSelect={onSelect} />
        </div>
      </div>
      <footer className="inspect-footer">
        <span>Snapshot of <a href={`${repoUrl(project.slug)}/tree/${report.revision}`} target="_blank" rel="noreferrer">{project.slug}</a> · {report.commits} non-merge commits · all contributors</span>
        <a className="micro-link" href={reliefSource} target="_blank" rel="noreferrer">How it works · C++20 <Icon name="upRight" size={13} /></a>
      </footer>
    </Modal>
  )
}
