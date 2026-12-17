import "./theme-switch.css";

function Sun() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </svg>
  );
}

function Moon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  );
}

/** AC-011.10: a sun and a moon in a pill. The knob slides to the mode in use and shows its sign. */
export function ThemeSwitch({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
  return (
    <button
      className="theme-switch"
      type="button"
      aria-label="Dark mode"
      aria-pressed={dark}
      onClick={onToggle}
    >
      <span className="theme-switch-track">
        <Sun />
        <Moon />
        <span className="theme-switch-knob">{dark ? <Moon /> : <Sun />}</span>
      </span>
    </button>
  );
}
