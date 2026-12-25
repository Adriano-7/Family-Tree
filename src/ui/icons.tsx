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

/** The house of Início, filled in: where the tree starts. */
export const HomeFilledIcon = () => (
  <Icon>
    <path d="M10 3.5 3.5 9h2v7h9V9h2Z" fill="currentColor" />
  </Icon>
)

export const WholeTreeIcon = () => (
  <Icon>
    <path d="M3.5 7V3.5H7M13 3.5h3.5V7M16.5 13v3.5H13M7 16.5H3.5V13" />
  </Icon>
)

/** Somebody with the people around them. */
export const FamilyIcon = () => (
  <Icon>
    <circle cx="7" cy="7" r="2.6" />
    <path d="M2.5 16c.3-2.8 2-4.3 4.5-4.3s4.2 1.5 4.5 4.3" />
    <path d="M12.5 4.7a2.5 2.5 0 0 1 0 4.7M14 12c2 .4 3.2 1.8 3.5 4" />
  </Icon>
)

/** One above the other: ancestors, the person, descendants. */
export const LineIcon = () => (
  <Icon>
    <circle cx="10" cy="3.8" r="1.8" />
    <circle cx="10" cy="10" r="1.8" />
    <circle cx="10" cy="16.2" r="1.8" />
    <path d="M10 5.6v2.6M10 11.8v2.6" />
  </Icon>
)

/** Two people and the way between them. */
export const RelationIcon = () => (
  <Icon>
    <circle cx="4.5" cy="13.5" r="2.2" />
    <circle cx="15.5" cy="13.5" r="2.2" />
    <path d="M4.5 11.3V6h11v5.3" />
  </Icon>
)

export const CloseIcon = () => (
  <Icon>
    <path d="m5.5 5.5 9 9M14.5 5.5l-9 9" />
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
