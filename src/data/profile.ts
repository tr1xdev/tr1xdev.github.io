/** Public copy only. Never infer a contact address from Git author metadata. */
export const profile = {
  handle: 'tr1xdev',
  role: 'Backend & systems developer',
  bio: 'I build messaging services in Go and native desktop tools in Rust. My latest project is Floe, a screen recorder that follows your clicks.',
  about: 'I like the parts of a system nobody sees: protocols, queues, storage and the failure modes between them.',
  process: 'I start with the contract between components, write tests for the awkward cases, then profile the parts that matter. I also build the interfaces for my own tools.',
  availability: 'Open to backend roles and projects',
  location: 'Moscow',
  timezone: 'Europe/Moscow',
  site: 'https://tr1xdev.github.io',
  source: 'https://github.com/tr1xdev/tr1xdev.github.io',
  links: {
    github: 'https://github.com/tr1xdev',
    email: '',     // Optional, leave blank to hide the mail link and copy action.
    telegram: '',  // Optional, a full https://t.me/... URL.
  },
}

export const sections = [
  { id: 'work', label: 'Work' },
  { id: 'about', label: 'About' },
  { id: 'contact', label: 'Contact' },
]

export const skills = [
  { label: 'Languages', tools: 'Go, Rust, C++, TypeScript, C' },
  { label: 'Services', tools: 'gRPC, Protobuf, GraphQL, Kafka' },
  { label: 'Storage', tools: 'PostgreSQL, Redis, SQLite, MongoDB' },
  { label: 'Tooling', tools: 'Linux, Docker, CMake, Git, React' },
]

// Full slugs matter: a project may live in an organization, and a short name
// such as "desktop" is not a unique repository identifier.
export const projects = {
  floe: {
    name: 'Floe',
    slug: 'floe-app/desktop',
    category: 'Screen recorder',
    stack: ['Rust', 'GPUI', 'FFmpeg'],
    summary: 'A local screen recorder for Windows, Linux and macOS. Trim a take, edit the camera moves and export to MP4 or GIF without changing the original.',
    decision: 'On Windows, Floe records the pointer separately from the video. A damped spring smooths the cursor and camera during playback, so you can adjust the zoom after recording.',
    sample: 'crates/floe-core/src/spring.rs',
    sampleLabel: 'See the spring model',
    preview: './work/floe.webp',
    width: 1056, height: 594,
    alt: 'Floe Studio with the recording preview, zoom timeline and appearance controls.',
  },
  aero: {
    name: 'Aerogram',
    slug: 'tr1xdev/aerogram-messenger',
    category: 'Messaging platform',
    stack: ['Go', 'gRPC', 'GraphQL', 'PostgreSQL', 'React'],
    summary: 'A real-time messenger with private chats, groups and channels. The React client speaks GraphQL to a Go backend built as a modular monolith.',
    decision: 'Inside the server, gRPC contracts separate chat, presence and message handling. The message service checks permissions before sending a message or loading history.',
    sample: 'backend/internal/services/messages_svc/service.go',
    sampleLabel: 'Read the message service',
    preview: './work/aero.webp',
    width: 1056, height: 660,
    alt: 'Aerogram in a desktop browser with a chat list and an open conversation.',
  },
} as const

export type ProjectId = keyof typeof projects
export const projectIds = Object.keys(projects) as ProjectId[]
export const reliefSource = `${profile.source}/tree/main/relief`
export const repoUrl = (slug: string) => `https://github.com/${slug}`

export const otherWork = [
  {
    name: 'Source Relief',
    summary: 'A Git history compiler that draws the maps on this page and finds files that change together.',
    stack: 'C++20 · CMake',
    url: reliefSource,
    icon: 'layers',
  },
  {
    name: 'go-shortener',
    summary: 'A URL shortener with Base62 links, a six-hour Redis cache and persistent storage in MongoDB.',
    stack: 'Go · React',
    url: repoUrl('tr1xdev/go-shortener'),
    icon: 'link',
  },
  {
    name: 'Reactive',
    summary: 'An archived collection of header-only utilities for strings, files, logging and platform information.',
    stack: 'C++',
    url: repoUrl('tr1xdev/Reactive'),
    icon: 'braces',
  },
] as const
