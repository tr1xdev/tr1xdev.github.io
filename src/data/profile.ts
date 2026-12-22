/** Public copy only. Never infer a contact address from Git author metadata. */
export const profile = {
  handle: 'tr1xdev',
  role: 'Backend & systems developer',
  bio: 'I build messaging services in Go and desktop apps in Rust.',
  about: 'I like the parts of a system you only notice when they break.',
  process: 'I work on protocols, queues and storage. I start with the contract between components, test the awkward cases and profile the parts that matter. I also design the interfaces for my tools.',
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
  { id: 'relief', label: 'Source Relief' },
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
    summary: 'A screen recorder that follows your clicks. Adjust the camera after recording, trim the take and export an MP4 or GIF. The original stays on your machine.',
    question: 'How does the camera stay smooth?',
    decision: 'On Windows, Floe records pointer movement separately from the video. A damped spring follows the pointer during playback. Solving the spring equation directly keeps the motion consistent at different frame rates.',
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
    summary: 'A messenger for private chats, groups and channels. A React client talks to a Go backend through GraphQL. PostgreSQL stores the conversations.',
    question: 'Where are posting rules enforced?',
    decision: 'The Go backend runs as a modular monolith with internal gRPC contracts. The message service checks the conversation type and member role before a post. In a channel, only owners and admins can publish.',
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
  {
    name: 'Datagram',
    summary: 'A transport experiment for an unfinished messenger. It includes DGProto libraries in Go and Rust and a Wireshark plugin.',
    stack: 'Go · Rust · Lua',
    url: repoUrl('datagram-messenger'),
    icon: 'layers',
  },
] as const
