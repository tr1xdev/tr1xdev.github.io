import { otherWork, profile, projects, projectIds, repoUrl } from '../data/profile'
import type { ProjectId } from '../data/profile'
import { sourceFile } from '../relief/maps'
import type { Selection } from '../relief/maps'
import { ReliefCase } from './ReliefCase'
import { Icon } from './Icons'

type OnOpen = (s: Selection) => void

function Project({ id, onOpen }: { id: ProjectId; onOpen: OnOpen }) {
  const project = projects[id]
  const url = repoUrl(project.slug)
  return (
    <article className="case" aria-labelledby={`${id}-name`}>
      <a className={`case-preview preview-${id}`} href={project.preview} target="_blank" rel="noreferrer" aria-label={`Open ${project.name} screenshot at full size`}>
        <img src={project.preview} width={project.width} height={project.height} alt={project.alt} decoding="async" loading="lazy" />
      </a>
      <div className="case-body">
        <div className="case-title">
          <h3 id={`${id}-name`}><a className="project-name" href={url} target="_blank" rel="noreferrer">{project.name} <Icon name="upRight" size={23} /></a></h3>
          <span>{project.category}</span>
        </div>
        <p className="case-copy">{project.summary}</p>
        <ul className="tags" aria-label="Technology stack">{project.stack.map((s) => <li key={s}>{s}</li>)}</ul>
        <details className="decision">
          <summary>{project.question} <Icon name="plus" size={16} /></summary>
          <p>{project.decision}</p>
          <a href={sourceFile(id, project.sample)} className="text-link" target="_blank" rel="noreferrer">
            {project.sampleLabel} <Icon name="upRight" size={15} />
          </a>
        </details>
        <div className="case-actions">
          <a href={url} target="_blank" rel="noreferrer" className="text-link">Source <Icon name="upRight" size={15} /></a>
          {id === 'floe' && <a href={`${url}/releases/latest`} target="_blank" rel="noreferrer" className="text-link">Download <Icon name="upRight" size={15} /></a>}
          <button type="button" className="text-link js-only" aria-label={`Git map for ${project.name}`} onClick={() => onOpen({ id, rank: 0 })}>
            <Icon name="layers" size={16} /> Git map
          </button>
        </div>
      </div>
    </article>
  )
}

export function Work({ onOpen }: { onOpen: OnOpen }) {
  return (
    <section className="section wrap" id="work" aria-labelledby="work-title">
      <div className="section-head">
        <h2 id="work-title">Selected work</h2>
        <a className="text-link" href={`${profile.links.github}?tab=repositories`} target="_blank" rel="noreferrer">All repos <Icon name="upRight" size={16} /></a>
      </div>
      <div className="case-grid">
        {projectIds.map((id) => <Project key={id} id={id} onOpen={onOpen} />)}
      </div>
      <ReliefCase onOpen={onOpen} />
      <ul className="more-work" aria-label="Tools and libraries">
        {otherWork.map((item) => (
          <li key={item.url}>
            <a href={item.url} target="_blank" rel="noreferrer">
              <span className="tool-name"><Icon name={item.icon} size={20} /> {item.name}</span>
              <span className="tool-copy">{item.summary}</span>
              <span className="tool-stack">{item.stack}</span>
              <Icon name="upRight" size={20} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
