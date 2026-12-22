import { useState } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import { Icon } from '../components/Icons'
import { projects, projectIds } from '../data/profile'
import type { ProjectId } from '../data/profile'
import { maps, peak } from './maps'
import type { Probe, Report, Selection } from './maps'

// Projection can hide a sample behind a nearer hill. Let pointer users snap
// to nearby readings, and expose *every* reading through the inspector controls.
function nearest(event: MouseEvent, report: Report, includeEmpty: boolean) {
  const box = event.currentTarget.getBoundingClientRect()
  const x = (event.clientX - box.left) / box.width * report.width
  const y = (event.clientY - box.top) / box.height * report.height
  let best: Probe | undefined
  let distance = (report.width * .052) ** 2
  report.files.forEach((file, rank) => {
    file.points.forEach(([px, py], bin) => {
      if (!includeEmpty && !file.bins[bin]) return
      const d = (px - x) ** 2 + (py - y) ** 2
      if (d <= distance) {
        best = { rank, bin }
        distance = d
      }
    })
  })
  return best
}

type Props = Selection & { inspect?: boolean; onProbe: (p: Probe) => void }

export function Terrain({ id, rank, bin, inspect = false, onProbe }: Props) {
  const report = maps[id]
  const file = report.files[rank]
  const index = bin ?? peak(file)
  const [x, y] = file.points[index]
  const style = { '--x': `${100 * x / report.width}%`, '--y': `${100 * y / report.height}%` } as CSSProperties
  return (
    <span key={id} className={`terrain ${inspect ? 'is-inspecting' : ''}`} style={style} aria-hidden={inspect || undefined}
      onPointerMove={inspect ? undefined : (event) => {
        if (event.pointerType !== 'mouse') return
        const probe = nearest(event, report, false)
        if (probe && (probe.rank !== rank || probe.bin !== index)) onProbe(probe)
      }}
      onClick={inspect ? (event) => {
        const probe = nearest(event, report, true)
        if (probe) onProbe(probe)
      } : undefined}
    >
      <img src={report.image} alt="" width={report.width} height={report.height} draggable="false" fetchPriority="high" />
      {inspect && (
        <svg className="terrain-traces" viewBox={`0 0 ${report.width} ${report.height}`} fill="none">
          <polyline points={file.points.join(' ')} />
          {file.points.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={file.bins[i] ? 15 : 9} />)}
        </svg>
      )}
      <span className="map-pin" />
      {!inspect && (
        <span className="map-label">
          <b>{file.path.split('/').pop()}</b>
          <span>{file.bins[index]} of {report.windows[index].size} commits</span>
        </span>
      )}
    </span>
  )
}

export function HeroMap({ onOpen }: { onOpen: (s: Selection) => void }) {
  const [id, setId] = useState<ProjectId>('floe')
  const [probe, setProbe] = useState<Probe>({ rank: 0 })
  const report = maps[id]
  const open = () => onOpen({ id, ...probe })
  return (
    <figure className="hero-map" aria-label="Source Relief, a map of Git history">
      <div className="plot-field">
        <a href={report.image} className="plot-button" aria-haspopup="dialog"
          onPointerLeave={() => setProbe({ rank: 0 })}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            // Touch has no hover preview. Resolve a tap directly against the
            // native samples; keyboard activation opens the announced file.
            const tapped = event.detail ? nearest(event, report, false) : undefined
            onOpen({ id, ...(tapped ?? probe) })
          }}
        >
          <span className="sr-only">Inspect {projects[id].name} Git history, {report.commits} commits: </span>
          <Terrain id={id} {...probe} onProbe={setProbe} />
        </a>
      </div>
      <figcaption className="plot-caption">
        <div className="repo-switch" role="group" aria-label="Preview repository">
          {projectIds.map((key) => (
            <button type="button" className="js-only" key={key} aria-pressed={key === id}
              aria-label={`Show ${projects[key].name} map`}
              onClick={() => { setProbe({ rank: 0 }); setId(key) }}>{projects[key].name}</button>
          ))}
        </div>
        <span className="plot-name"><span className="sr-only">{projects[id].name} · </span>{report.commits} commits</span>
        <button type="button" className="plot-action js-only" onClick={open}>Explore map <Icon name="expand" size={16} /></button>
        <a className="plot-static" href={report.image}>Floe · Open SVG <Icon name="upRight" size={14} /></a>
      </figcaption>
    </figure>
  )
}
