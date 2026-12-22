import { useState } from 'react'
import type { PointerEvent } from 'react'
import { Icon } from '../components/Icons'
import { projects } from '../data/profile'
import type { ProjectId } from '../data/profile'
import { maps } from './maps'
import type { Selection } from './maps'

type TerrainProps = Selection & { inspect?: boolean; onTrace: (rank: number) => void }

/** The full landscape is a cacheable image. Only the sixteen data curves go
 * into the DOM for hit testing. No render loop, pixel reads or GPU context. */
export function Terrain({ id, rank, inspect = false, onTrace }: TerrainProps) {
  const { image, width, height, files } = maps[id]
  const active = files[rank]
  const [x, y] = active.peak
  const side = x / width < 0.38 ? 'right' : 'left'
  const hover = (event: PointerEvent, i: number) => {
    if (event.pointerType === 'mouse' && !inspect) onTrace(i)
  }
  return (
    <span className={`terrain ${inspect ? 'is-inspecting' : ''}`} aria-hidden={inspect || undefined}>
      <img src={image} alt="" width={width} height={height} draggable="false" fetchPriority="high" />
      <svg viewBox={`0 0 ${width} ${height}`} className="terrain-traces" aria-hidden="true" fill="none">
        <path className="terrain-current" d={active.curve} />
        {files.map((file, i) => (
          <path
            key={file.path} d={file.curve} className="terrain-target"
            onPointerEnter={(event) => hover(event, i)}
            onClick={inspect ? () => onTrace(i) : undefined}
          />
        ))}
      </svg>
      <span className={`map-pin label-${side}`} style={{ left: `${x / width * 100}%`, top: `${y / height * 100}%` }}>
        {!inspect && (
          <span className="map-label">
            <b>{active.path.split('/').pop()}</b>{' '}<span>{active.touches} commits</span>
          </span>
        )}
      </span>
    </span>
  )
}

/** Click anywhere to open the exact row in the inspector. On touch, the
 * graphic is one large target rather than sixteen very narrow touch targets. */
export function HeroMap({ onOpen }: { onOpen: (s: Selection) => void }) {
  const [id, setId] = useState<ProjectId>('floe')
  const [rank, setRank] = useState(0)
  const next = id === 'floe' ? 'aero' : 'floe'
  return (
    <figure className="hero-map" aria-label="Source Relief, a map of Git history">
      <div className="plot-field">
        <span className="register top-left" aria-hidden="true" />
        <span className="register top-right" aria-hidden="true" />
        <span className="register bottom-left" aria-hidden="true" />
        <span className="register bottom-right" aria-hidden="true" />
        <a
          href={maps[id].image} className="plot-button" aria-haspopup="dialog"
          onClick={(event) => {
            // Without JavaScript, or on a modified click, open the vector itself.
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            onOpen({ id, rank })
          }}
        >
          <span className="sr-only">Inspect {projects[id].name} Git history: </span>
          <Terrain id={id} rank={rank} onTrace={setRank} />
        </a>
      </div>
      <figcaption className="plot-caption">
        <span className="plot-name"><Icon name="layers" size={16} /> {projects[id].name} <span>/</span> {maps[id].commits} commits</span>
        <button type="button" className="plot-action" onClick={() => onOpen({ id, rank })}>Explore map <Icon name="expand" size={15} /></button>
        <button
          type="button" className="map-switch" aria-label={`Show ${projects[next].name} map`} title={`Show ${projects[next].name}`}
          onClick={() => { setRank(0); setId(next) }}
        ><Icon name="right" size={16} /></button>
      </figcaption>
    </figure>
  )
}
