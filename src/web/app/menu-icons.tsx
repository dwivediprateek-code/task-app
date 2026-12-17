import type { ReactNode } from "react";

// D-122: four small inline drawings for the menu, so no icon package is needed. They are drawn
// by the stroke of the page's text colour, and hidden from screen readers (the word is there).
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="app-menu-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export function ReadyIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.8 2.8L16 9.8" />
    </Icon>
  );
}

export function UnsortedIcon() {
  return (
    <Icon>
      <path d="M4 13l2.5-7h11L20 13v5H4z" />
      <path d="M4 13h4.5l1 2h5l1-2H20" />
    </Icon>
  );
}

export function ProjectsIcon() {
  return (
    <Icon>
      <path d="M3.5 7.5V18h17V9h-8.5l-2-2.5h-6z" />
    </Icon>
  );
}

export function MoreIcon() {
  return (
    <Icon>
      <circle cx="6" cy="12" r="1.3" />
      <circle cx="12" cy="12" r="1.3" />
      <circle cx="18" cy="12" r="1.3" />
    </Icon>
  );
}
