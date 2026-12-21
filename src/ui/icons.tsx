import type { ReactNode } from 'react'

// Small line drawings for the controls. They are decoration: the button carries the name.
const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 20 20"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

export const HomeIcon = () => (
  <Icon>
    <path d="M3.5 9 10 3.5 16.5 9" />
    <path d="M5.5 8v8h9V8" />
  </Icon>
)

export const WholeTreeIcon = () => (
  <Icon>
    <path d="M3.5 7V3.5H7M13 3.5h3.5V7M16.5 13v3.5H13M7 16.5H3.5V13" />
  </Icon>
)

/** Somebody in the middle, and how far around them to look. */
export const DistanceIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="1.7" />
    <path d="M10 5.6a4.4 4.4 0 1 0 4.4 4.4M10 2a8 8 0 1 0 8 8" />
  </Icon>
)

export const PlusIcon = () => (
  <Icon>
    <path d="M10 4v12M4 10h12" />
  </Icon>
)

export const SearchIcon = () => (
  <Icon>
    <circle cx="9" cy="9" r="5" />
    <path d="m13 13 3.5 3.5" />
  </Icon>
)

export const IdentifyIcon = () => (
  <Icon>
    <path d="M3.5 7V5.5a2 2 0 0 1 2-2H7M13 3.5h1.5a2 2 0 0 1 2 2V7M16.5 13v1.5a2 2 0 0 1-2 2H13M7 16.5H5.5a2 2 0 0 1-2-2V13" />
    <circle cx="10" cy="8.4" r="2.1" />
    <path d="M6.5 14c.7-1.5 2-2.3 3.5-2.3s2.8.8 3.5 2.3" />
  </Icon>
)
