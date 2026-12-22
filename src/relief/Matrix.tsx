import type { KeyboardEvent } from 'react'
import type { Probe, Report } from './maps'

// One color scale for all rows, including zero. Unlike the surface, this is a
// literal view of each count. A single Tab stop covers even the occluded cells.
const colors = ['#29292b', '#743d29', '#b95428', '#e87836', '#fca862', '#ffe4bd']
const cellId = (row: number, col: number) => `sample-${row}-${col}`
function shortName(path: string) {
  const parts = path.split('/').filter((part) => part !== 'src')
  return parts.slice(-2).join('/')
}

type Props = { report: Report; rank: number; bin: number; onProbe: (probe: Probe) => void }

export function Matrix({ report, rank, bin, onProbe }: Props) {
  const max = Math.max(...report.files.flatMap((file) => file.bins))
  const last = report.windows.length - 1
  const move = (event: KeyboardEvent) => {
    let x = bin, y = rank
    switch (event.key) {
      case 'ArrowLeft': x--; break
      case 'ArrowRight': x++; break
      case 'ArrowUp': y--; break
      case 'ArrowDown': y++; break
      case 'Home': x = 0; break
      case 'End': x = last; break
      default: return
    }
    event.preventDefault()
    onProbe({ rank: Math.max(0, Math.min(report.files.length - 1, y)), bin: Math.max(0, Math.min(last, x)) })
  }
  return (
    <div className="matrix-wrap">
      <div className="matrix" role="grid" aria-label="Files by commit group, use arrow keys to navigate"
        tabIndex={0} aria-activedescendant={cellId(rank, bin)} onKeyDown={move}>
        {report.files.map((file, row) => (
          <div key={file.path} role="row" className={row === rank ? 'selected-row' : ''}>
            <span role="rowheader" title={file.path}>{shortName(file.path)}</span>
            {file.bins.map((n, col) => {
              const label = `${file.path}, group ${col + 1}: ${n} of ${report.windows[col].size} commits`
              return (
                <span key={col} id={cellId(row, col)} role="gridcell" aria-label={label} title={label}
                  aria-selected={row === rank && col === bin}
                  style={{ backgroundColor: colors[Math.ceil((colors.length - 1) * n / max)] }}
                  onClick={() => onProbe({ rank: row, bin: col })} />
              )
            })}
          </div>
        ))}
      </div>
      <div className="matrix-key">0 {colors.map((color) => <i key={color} style={{ backgroundColor: color }} />)} {max} commits</div>
    </div>
  )
}
