import { useEffect, useRef, useState } from 'react'
import { profile, sections } from '../data/profile'
import { Icon, Mark } from './Icons'

export function Nav({ onPalette }: { onPalette: () => void }) {
  const [open, setOpen] = useState(false)
  const [shortcut, setShortcut] = useState('Ctrl K')
  const toggle = useRef<HTMLButtonElement>(null)
  const header = useRef<HTMLElement>(null)

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setShortcut('⌘ K')
  }, [])

  useEffect(() => {
    if (!open) return
    const dismiss = () => setOpen(false)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss()
        toggle.current?.focus({ preventScroll: true })
      }
    }
    const outside = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) dismiss()
    }
    const wide = window.matchMedia('(min-width: 721px)')
    wide.addEventListener('change', dismiss)
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      wide.removeEventListener('change', dismiss)
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])

  return (
    <header ref={header} className="masthead print:hidden">
      <div className="wrap nav-inner">
        <a className="brand" href="#top" onClick={() => setOpen(false)}><Mark /> {profile.handle}</a>
        <div className="nav-tools">
          <button type="button" className="key-hint js-only" aria-label={`${shortcut}: Open command palette`} aria-keyshortcuts="Control+k Meta+k /" onClick={() => { setOpen(false); onPalette() }}>
            <Icon name="search" size={15} /><kbd>{shortcut}</kbd>
          </button>
          <a className="nav-external" href={profile.links.github} target="_blank" rel="noreferrer">GitHub <Icon name="upRight" size={15} /></a>
          <button
            ref={toggle} type="button" className="nav-toggle icon-button js-only"
            onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="navigation" aria-label={open ? 'Close menu' : 'Open menu'}
          ><Icon name={open ? 'close' : 'menu'} size={23} /></button>
        </div>
        <nav id="navigation" aria-label="Sections" className={open ? 'nav-links is-open' : 'nav-links'}>
          {sections.map((s) => <a key={s.id} href={`#${s.id}`} onClick={() => setOpen(false)}>{s.label}</a>)}
          <button type="button" className="menu-commands" onClick={() => { setOpen(false); onPalette() }}>Commands <Icon name="keyboard" size={21} /></button>
        </nav>
      </div>
    </header>
  )
}
