import { projects, reliefSource, repoUrl } from '../data/profile'
import { maps, sourceFile } from '../relief/maps'
import type { Selection } from '../relief/maps'
import { Icon } from './Icons'

// Look up the story by path, not by position in the ranking. A refreshed
// snapshot may have different ranks or too few shared edits to tell it.
const report = maps.floe
const rank = report.files.findIndex((f) => f.path === 'crates/floe-capture/src/export/render.rs')
const file = report.files[rank]
const tests = file?.review.find((p) => p.path === 'crates/floe-capture/src/export/tests.rs')
const url = repoUrl(projects.floe.slug)

function Overlap() {
  if (!tests) return null
  const shared = tests.together
  const either = file.focused + tests.touches - shared
  const segments = `${file.focused - shared}fr ${shared}fr ${tests.touches - shared}fr`
  return (
    <figure className="overlap" aria-label="Floe export files that change together">
      <figcaption>
        <span>Floe <span className="divider">/</span> GIF export</span>
        <a className="micro-link" href={`${url}/tree/${report.revision}`} target="_blank" rel="noreferrer">
          {report.revision.slice(0, 7)} <Icon name="upRight" size={13} />
        </a>
      </figcaption>
      <div className="overlap-name">
        <a href={sourceFile('floe', file.path)} target="_blank" rel="noreferrer">render.rs <Icon name="upRight" size={13} /></a>
        <span>{file.focused} commits</span>
      </div>
      <div className="overlap-chart" aria-hidden="true" style={{ gridTemplateColumns: segments }}>
        <i /><b /><b /><i />
      </div>
      <div className="overlap-name">
        <a href={sourceFile('floe', tests.path)} target="_blank" rel="noreferrer">tests.rs <Icon name="upRight" size={13} /></a>
        <span>{tests.touches} commits</span>
      </div>
      <p>Of the {either} commits that touched either file, <strong>{shared} changed both</strong>. This count excludes commits that touched more than 10 files.</p>
      <a className="text-link" href={`${url}/commit/${tests.evidence}`} target="_blank" rel="noreferrer">
        See a shared change <Icon name="upRight" size={15} />
      </a>
    </figure>
  )
}

export function ReliefCase({ onOpen }: { onOpen: (s: Selection) => void }) {
  return (
    <section className="relief-case" id="relief" aria-labelledby="relief-heading">
      <div className="relief-story">
        <p className="tool-type"><Icon name="layers" size={17} /> C++20 · Git · CMake</p>
        <h3 id="relief-heading">Source Relief</h3>
        <p className="case-copy">I built the tool behind the terrain on this page to answer a question before I commit: <em>which other files should I check?</em></p>
        <p className="case-copy">It reads staged paths, finds files that often change with them and points to a real commit for each suggestion. It runs locally.</p>
        <div className="case-actions">
          <a href={reliefSource} target="_blank" rel="noreferrer" className="text-link">Build the CLI <Icon name="upRight" size={15} /></a>
          {tests && <button type="button" className="text-link js-only" onClick={() => onOpen({ id: 'floe', rank, review: true })}>
            Inspect this pair <Icon name="expand" size={16} />
          </button>}
        </div>
      </div>
      <Overlap />
    </section>
  )
}
