import { projects, repoUrl } from '../data/profile'
import type { ProjectId } from '../data/profile'
import floe from './maps/floe.json'
import aero from './maps/aero.json'
import floeImage from './maps/floe.svg'
import aeroImage from './maps/aero.svg'

// Both products of a native build travel together. See relief/README.md. The
// site never needs source checkouts, a compiler, or a third-party chart library.
export const maps = {
  floe: { ...floe, image: floeImage },
  aero: { ...aero, image: aeroImage },
}
export type Report = typeof maps.floe
export type Selection = { id: ProjectId; rank: number }

export function sourceFile(id: ProjectId, path: string) {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return `${repoUrl(projects[id].slug)}/blob/${maps[id].revision}/${encoded}`
}

export const mapHash = ({ id, rank }: Selection) => `#map/${id}/${rank + 1}`

// Only match public ASCII routes. Never decode an arbitrary location.hash:
// punctuation such as '/#%' is a legal browser URL but an invalid URI escape.
export function readMap(hash: string): Selection | null {
  const match = /^#map\/([a-z]+)(?:\/([1-9]\d?))?$/.exec(hash)
  if (!match || !Object.hasOwn(maps, match[1])) return null
  const id = match[1] as ProjectId
  const rank = Number(match[2] ?? 1) - 1
  return rank < maps[id].files.length ? { id, rank } : null
}
