import { useEffect, useRef, useState } from 'react'
import { profile, sections, projectIds, projects, repoUrl } from './data/profile'
import { Nav } from './components/Nav'
import { Hero } from './components/Hero'
import { Work } from './components/Work'
import { About } from './components/About'
import { Contact, address } from './components/Contact'
import { CommandPalette } from './components/CommandPalette'
import type { Command } from './components/CommandPalette'
import { Inspector } from './relief/Inspector'
import { mapHash, readMap } from './relief/maps'
import type { Selection } from './relief/maps'

export default function App() {
  const [palette, setPalette] = useState(false)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [notice, setNotice] = useState('')
  const timer = useRef(0)

  useEffect(() => {
    const sync = () => {
      const map = readMap(location.hash)
      setSelection(map)
      if (map) setPalette(false)
    }
    sync()
    // Dev builds mount after the browser's initial attempt to resolve a fragment.
    if (/^#[a-z]+$/.test(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    window.addEventListener('hashchange', sync)
    return () => { window.removeEventListener('hashchange', sync); window.clearTimeout(timer.current) }
  }, [])

  // One Back operation closes the inspector even after exploring many files.
  // A shared deep link must instead close in place, not leave the portfolio.
  const openMap = (next: Selection) => {
    if (selection) history.replaceState(history.state, '', mapHash(next))
    else history.pushState({ fromPortfolio: true }, '', mapHash(next))
    setSelection(next)
  }
  const closeMap = () => {
    if (history.state?.fromPortfolio) history.back()
    else {
      history.replaceState(null, '', location.pathname + location.search)
      setSelection(null)
    }
  }

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (selection || e.isComposing || e.repeat || e.altKey) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((open) => !open)
      } else if (e.key === '/' && !palette && !e.ctrlKey && !e.metaKey &&
                 !(e.target as Element)?.closest?.('input, textarea, select, [contenteditable]')) {
        e.preventDefault()
        setPalette(true)
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [selection, palette])

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setNotice('Copied to clipboard')
    } catch {
      setNotice('Clipboard unavailable. Select the text to copy it.')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNotice(''), 2500)
  }

  const commands: Command[] = [
    ...[{ id: 'top', label: 'Top' }, ...sections].map((s) => ({
      group: 'Go to', label: s.label, run: () => { location.hash = s.id },
    })),
    ...projectIds.map((id) => ({ group: 'Map', label: `${projects[id].name} history`, run: () => openMap({ id, rank: 0 }) })),
    ...projectIds.map((id) => ({ group: 'Code', label: projects[id].name, run: () => window.open(repoUrl(projects[id].slug), '_blank', 'noopener,noreferrer') })),
    { group: 'Open', label: 'GitHub profile', run: () => window.open(profile.links.github, '_blank', 'noopener,noreferrer') },
    { group: 'Open', label: 'Portfolio source', run: () => window.open(profile.source, '_blank', 'noopener,noreferrer') },
    { group: 'Copy', label: 'Contact address', run: () => copy(address) },
    { group: 'Copy', label: 'Link to this site', run: () => copy(profile.site) },
    { group: 'Export', label: 'Print / save as PDF', run: () => window.print() },
  ]

  return (
    <div id="top">
      <a className="skip" href="#work">Skip to projects</a>
      <Nav onPalette={() => setPalette(true)} />
      <main>
        <Hero onOpen={openMap} />
        <Work onOpen={openMap} />
        <About />
      </main>
      <Contact onCopy={() => copy(address)} />
      {selection && <Inspector selection={selection} onSelect={openMap} onDismiss={closeMap} />}
      {palette && <CommandPalette commands={commands} onDismiss={() => setPalette(false)} />}
      <div className="toast" role="status">{notice}</div>
    </div>
  )
}
