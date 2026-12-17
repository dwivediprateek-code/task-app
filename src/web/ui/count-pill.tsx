import "./count-pill.css";

/** AC-011.4 and AC-011.2: a count in a small pill, such as a place's tasks or Unsorted's. */
export function CountPill({ count, className }: { count: number; className?: string }) {
  return <span className={`count-pill${className ? ` ${className}` : ""}`}>{count}</span>;
}
