import { profile } from '../data/profile'
import { Icon, Mark } from './Icons'

const { links } = profile
export const address = links.email || links.telegram || links.github
export const addressText = address.replace(/^https?:\/\//, '')

export function Contact({ onCopy }: { onCopy: () => void }) {
  return (
    <footer className="wrap">
      <section id="contact" className="section contact" aria-labelledby="contact-title">
        <div>
          {profile.availability && <p className="availability">{profile.availability}</p>}
          <h2 id="contact-title">Get in touch<span>.</span></h2>
        </div>
        <div className="contact-actions">
          <a className="contact-address" href={links.email ? `mailto:${address}` : address} target={links.email ? undefined : '_blank'} rel="noreferrer">
            {addressText} <Icon name="upRight" size={24} />
          </a>
          <button aria-label={`Copy ${links.email ? 'email' : 'link'}`} title="Copy to clipboard" className="icon-button js-only" type="button" onClick={onCopy}><Icon name="copy" size={19} /></button>
          {links.email && links.telegram && <a href={links.telegram} className="text-link" target="_blank" rel="noreferrer">Telegram <Icon name="upRight" /></a>}
        </div>
      </section>
      <div className="colophon">
        <span className="flex items-center gap-2"><Mark /> © <time suppressHydrationWarning>{new Date().getFullYear()}</time> {profile.handle}</span>
        <a className="text-link" href={profile.source} target="_blank" rel="noreferrer">Site source <Icon name="upRight" size={14} /></a>
        <a className="text-link" href="#top">Back to top <Icon name="up" size={14} /></a>
      </div>
    </footer>
  )
}
