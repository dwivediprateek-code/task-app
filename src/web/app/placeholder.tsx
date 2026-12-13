import { useHealth } from "../data/health.ts";
import "./placeholder.css";

/** Shown until feature 001 replaces it. Proves the screen, server and database work together. */
export function Placeholder() {
  const health = useHealth();
  const status = health.isFetching
    ? "Checking the connection"
    : health.data?.database === "connected"
      ? "Connected"
      : "Not connected";

  return (
    <main className="placeholder">
      <h1>Nothing to do yet</h1>
      <p>The first feature will appear here.</p>
      <p role="status">{status}</p>
      <button type="button" onClick={() => void health.refetch()}>
        Check again
      </button>
    </main>
  );
}
