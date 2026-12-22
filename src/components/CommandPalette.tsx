import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icons'
import { Modal } from './Modal'

export type Command = { label: string; group: string; run: () => void }

export function CommandPalette({ commands, onDismiss }: { commands: Command[]; onDismiss: () => void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const choices = commands.filter((c) => `${c.group} ${c.label}`.toLowerCase().includes(query.trim().toLowerCase()))
  const run = (command?: Command) => {
    if (!command) return
    // External links and the clipboard need the original user gesture.
    onDismiss()
    command.run()
  }
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [index, query])

  return (
    <Modal titleId="palette-title" className="palette" onDismiss={onDismiss}>
      <h2 className="sr-only" id="palette-title">Command palette</h2>
      <div className="palette-input">
        <Icon name="search" size={20} />
        <input
          data-initial-focus type="text" role="combobox" aria-controls="commands" aria-expanded="true" autoComplete="off"
          aria-label="Search commands" aria-activedescendant={choices[index] ? `option-${index}` : undefined}
          value={query} placeholder="Search commands…" onChange={(event) => { setQuery(event.target.value); setIndex(0) }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') { event.preventDefault(); run(choices[index]) }
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
            event.preventDefault()
            const n = choices.length || 1
            setIndex((index + (event.key === 'ArrowUp' ? -1 : 1) + n) % n)
          }}
        />
        <button type="button" aria-label="Esc: close commands" onClick={onDismiss}><kbd>Esc</kbd></button>
      </div>
      <ul id="commands" ref={list} role="listbox" aria-label="Commands">
        {choices.map((command, i) => (
          <li key={command.label} id={`option-${i}`} role="option" aria-selected={i === index}
            onMouseMove={() => setIndex(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => run(command)}>
            <span>{command.group}</span> {command.label}
          </li>
        ))}
      </ul>
      {choices.length === 0 && <p className="p-5 text-muted" role="status">No matching command</p>}
    </Modal>
  )
}
