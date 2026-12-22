import { profile } from '../data/profile'
import { HeroMap } from '../relief/Terrain'
import type { Selection } from '../relief/maps'
import { Icon } from './Icons'

export function Hero({ onOpen }: { onOpen: (s: Selection) => void }) {
  return (
    <section className="hero wrap" aria-labelledby="wordmark">
      <div className="hero-copy">
        {profile.availability && <p className="availability">{profile.availability}</p>}
        <h1 id="wordmark">{profile.handle}<span aria-hidden="true" /></h1>
        <p className="role">{profile.role}</p>
        <p className="intro">{profile.bio}</p>
        <div className="mt-8 flex flex-wrap gap-3 print:hidden">
          <a href="#work" className="button primary">View work <Icon name="down" /></a>
          <a href="#contact" className="button secondary">Get in touch</a>
        </div>
      </div>
      <HeroMap onOpen={onOpen} />
    </section>
  )
}
