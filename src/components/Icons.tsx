// One stroke vocabulary for controls, with text labels on the controls themselves.
const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  upRight: 'M5 19 19 5M6 5h13v13',
  right: 'M3 12h18m-8-8 8 8-8 8',
  left: 'M21 12H3m8-8-8 8 8 8',
  down: 'M12 3v18m-8-8 8 8 8-8',
  up: 'M12 21V3m-8 8 8-8 8 8',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  close: 'm5 5 14 14M19 5 5 19',
  menu: 'M3 8h18M3 16h18',
  plus: 'M4 12h16M12 4v16',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  layers: 'M2 7 12 2l10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  braces: 'M9 3H7a2 2 0 0 0-2 2v4a3 3 0 0 1-3 3 3 3 0 0 1 3 3v4a2 2 0 0 0 2 2h2M15 3h2a2 2 0 0 1 2 2v4a3 3 0 0 0 3 3 3 3 0 0 0-3 3v4a2 2 0 0 1-2 2h-2',
  copy: 'M9 8h11v13H9zM5 16H3V3h11v2',
  pin: 'M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  download: 'M12 2v13M6 9l6 6 6-6M3 15v6h18v-6',
  check: 'm4 12 5 5L20 6',
  keyboard: 'M2 5h20v14H2zM6 9h.3M10 9h.3M14 9h.3M18 9h.3M6 12h.3M10 12h.3M14 12h.3M18 12h.3M8 15h8',
  chevron: 'm6 9 6 6 6-6',
}

export function Icon({ name, size = 17 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}

/** Three peaks, drawn on the same incline as the mark in the tab icon. */
export function Mark() {
  return (
    <svg width="36" height="28" viewBox="0 0 36 28" className="text-accent" aria-hidden="true" fill="currentColor">
      <path d="M0 24 12 4h6L6 24zm10 0L22 4h6L16 24zm10 0 9-15 3 5-6 10zm10 0 3-5 3 5z" />
    </svg>
  )
}
