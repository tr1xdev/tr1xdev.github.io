import { projects, repoUrl } from '../data/profile'
import type { ProjectId } from '../data/profile'
import floe from './maps/floe.json'
import aero from './maps/aero.json'
import floeImage from './maps/floe.svg'
import aeroImage from './maps/aero.svg'

// Source Relief v2. The browser reads the points emitted by the very same
// projection as the artwork. It never has to reconstruct the surface.
export const maps = {
  floe: { ...floe, image: floeImage },
  aero: { ...aero, image: aeroImage },
}
export type Report = typeof maps.floe
export type Row = Report['files'][number]
export type Probe = { rank: number; bin?: number }
export type Selection = Probe & { id: ProjectId; review?: boolean }

export function peak(file: Row) {
  return file.bins.indexOf(Math.max(...file.bins))
}

export function sourceFile(id: ProjectId, path: string) {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return `${repoUrl(projects[id].slug)}/blob/${maps[id].revision}/${encoded}`
}

export function mapHash({ id, rank, bin, review }: Selection) {
  return `#map/${id}/${rank + 1}${bin == null ? '' : `/${bin + 1}`}${review ? '/review' : ''}`
}

// Keep old links working. A bin is optional: without one the inspector starts
// on the first raw maximum. Do not decode arbitrary browser fragments.
export function readMap(hash: string): Selection | null {
  const match = /^#map\/([a-z]+)(?:\/([1-9]\d?)(?:\/([1-9]\d?))?(\/review)?)?$/.exec(hash)
  if (!match || !Object.hasOwn(maps, match[1])) return null
  const id = match[1] as ProjectId
  const rank = Number(match[2] ?? 1) - 1
  const bin = match[3] == null ? undefined : Number(match[3]) - 1
  if (rank >= maps[id].files.length || (bin != null && bin >= maps[id].windows.length)) return null
  return { id, rank, bin, review: Boolean(match[4]) }
}
