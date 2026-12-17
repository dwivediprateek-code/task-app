import "./count-pill.css";

/**
 * AC-011.4 and AC-011.2: a count in a small pill, such as Unsorted's. It is hidden from screen
 * readers, so whatever shows it says the count in words of its own.
 */
export function CountPill({ count, className }: { count: number; className?: string }) {
  return (
    <span className={`count-pill${className ? ` ${className}` : ""}`} aria-hidden="true">
      {count}
    </span>
  );
}
