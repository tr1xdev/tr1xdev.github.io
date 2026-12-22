import { Icon } from '../components/Icons'
import { Modal } from '../components/Modal'
import { projects, projectIds, repoUrl, reliefSource } from '../data/profile'
import { maps, peak, sourceFile } from './maps'
import type { Report, Selection } from './maps'
import { Terrain } from './Terrain'

const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Unlike the interpolated landscape, this chart is literal. One keyboard
 * slider covers all windows, so Tab doesn't need to traverse 24 tiny bars. */
function Timeline({ report, rank, url, active, setActive }: { report: Report; rank: number; url: string; active: number; setActive: (bin: number) => void }) {
  const { bins } = report.files[rank]
  const highest = Math.max(...bins)
  const { size } = report.windows[active]
  const end = report.files[rank].examples[active]
  const start = report.windows.slice(0, active).reduce((n, w) => n + w.size, 0) + 1
  const label = `Commits ${start} to ${start + size - 1}: ${bins[active]} of ${size} touch this file`
  return (
    <div className="windows">
      <div className="window-label"><span>Commits {start}–{start + size - 1}</span><b>{bins[active]} of {size} touch this file</b></div>
      <div className="bars" onPointerMove={(event) => {
        if (event.pointerType !== 'mouse') return
        const box = event.currentTarget.getBoundingClientRect()
        const next = Math.floor((event.clientX - box.left) * bins.length / box.width)
        setActive(Math.max(0, Math.min(bins.length - 1, next)))
      }}>
        {bins.map((value, i) => (
          <span key={i} className={i === active ? 'current' : ''} style={{ height: `${100 * value / highest}%` }} />
        ))}
        <input type="range" aria-label="Commit window" aria-valuetext={label} value={active} min={0} max={bins.length - 1}
          onChange={(event) => setActive(event.currentTarget.valueAsNumber)} />
      </div>
      {end && <a className="micro-link" href={`${url}/commit/${end}`} target="_blank" rel="noreferrer">
        View change · {end.slice(0, 7)} <Icon name="upRight" size={13} />
      </a>}
    </div>
  )
}

type Props = { selection: Selection; onSelect: (selection: Selection) => void; onDismiss: () => void }

export function Inspector({ selection: { id, rank, bin }, onSelect, onDismiss }: Props) {
  const report = maps[id]
  const project = projects[id]
  const item = report.files[rank]
  const url = repoUrl(project.slug)
  const select = (index: number) => onSelect({ id, rank: index })
  const step = (delta: number) => select((rank + delta + report.files.length) % report.files.length)
  return (
    <Modal titleId="relief-title" className="inspector" onDismiss={onDismiss}>
      <header className="inspector-top">
        <h2 id="relief-title"><Icon name="layers" size={22} /> Source Relief</h2>
        <button type="button" className="icon-button" data-initial-focus aria-label="Close map" onClick={onDismiss}><Icon name="close" size={21} /></button>
      </header>
      <div className="inspector-grid">
        <div className="inspect-view">
          <div className="map-tabs" role="group" aria-label="Repository">
            {projectIds.map((key) => (
              <button key={key} type="button" aria-pressed={key === id} onClick={() => onSelect({ id: key, rank: 0 })}>{projects[key].name}</button>
            ))}
            <a className="save-map" download={`${id}-relief.svg`} href={report.image} aria-label="Download SVG map"><Icon name="download" /> SVG</a>
          </div>
          <Terrain id={id} rank={rank} bin={bin} inspect onProbe={(probe) => onSelect({ id, ...probe })} />
          <div className="inspect-range">
            <span>{date.format(report.earliest * 1000)}</span><Icon name="right" size={16} /><span>{date.format(report.latest * 1000)}</span>
          </div>
          <p className="map-method">Commit groups run left to right. File rank runs back to front. Higher contours mean more changes nearby. The white line connects samples for one file.</p>
        </div>
        <div className="inspect-data">
          <div className="rank-row">
            <label htmlFor="map-rank">File {rank + 1} of {report.files.length} · by commits</label>
            <button type="button" className="icon-button" onClick={() => step(-1)} aria-label="Previous file"><Icon name="left" /></button>
            <button type="button" className="icon-button" onClick={() => step(1)} aria-label="Next file"><Icon name="right" /></button>
          </div>
          <div className="file-select">
            <select id="map-rank" value={rank} onChange={(event) => select(Number(event.target.value))}>
              {report.files.map((file, i) => <option key={file.path} value={i}>{file.path}</option>)}
            </select>
            <span>{item.path}</span><Icon name="chevron" />
          </div>
          <div className="file-count" aria-live="polite"><strong>{item.touches}</strong> / {report.commits} commits</div>
          <a href={sourceFile(id, item.path)} className="micro-link" target="_blank" rel="noreferrer">Open file at {report.revision.slice(0, 7)} <Icon name="upRight" size={13} /></a>
          <Timeline key={`${id}-${rank}`} report={report} rank={rank} url={url} active={bin ?? peak(item)} setActive={(bin) => onSelect({ id, rank, bin })} />
          <h3 className="related-title">Changed together <span>Shared commits</span></h3>
          <ul>
            {item.related.map((other) => (
              <li key={other.path}>
                <a className="related-file" href={sourceFile(id, other.path)} target="_blank" rel="noreferrer">
                  <span>{other.path}</span><b>{other.together}</b><Icon name="upRight" size={13} />
                </a>
              </li>
            ))}
          </ul>
          {!item.related.length && <p>No other tracked files changed in these commits.</p>}
        </div>
      </div>
      <footer className="inspect-footer">
        <span>Snapshot of <a href={`${url}/tree/${report.revision}`} target="_blank" rel="noreferrer">{project.slug}</a> · {report.commits} non-merge commits · all contributors</span>
        <a className="micro-link" href={reliefSource} target="_blank" rel="noreferrer">How it works · C++20 <Icon name="upRight" size={13} /></a>
      </footer>
    </Modal>
  )
}
