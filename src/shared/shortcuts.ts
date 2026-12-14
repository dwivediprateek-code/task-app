/**
 * R-011: only the shortcuts that work so far are listed, so nothing is promised early.
 * Keys are shown to a person; the handling itself lives in the app.
 */
export const shortcuts = [
  { keys: ["N"], description: "Catch a thought" },
  { keys: ["S"], description: "Sort loose ends" },
  { keys: ["W"], description: "Weekly reset" },
  { keys: ["G", "R"], description: "Go to Ready" },
  { keys: ["G", "U"], description: "Go to Unsorted" },
  { keys: ["G", "P"], description: "Go to Projects" },
  { keys: ["G", "L"], description: "Go to Later" },
  { keys: ["Ctrl", "Enter"], description: "File the card" },
  { keys: ["1", "–", "8"], description: "Choose a place on a card" },
  { keys: ["?"], description: "Show this list" },
] as const;

export const shortcutStorageKey = "taskapp-shortcuts";

/** The switch is kept on this device only. If it can't be read, shortcuts stay on. */
export function shortcutsEnabled(): boolean {
  try {
    return localStorage.getItem(shortcutStorageKey) !== "off";
  } catch {
    return true;
  }
}

export function setShortcutsEnabled(on: boolean): void {
  try {
    localStorage.setItem(shortcutStorageKey, on ? "on" : "off");
  } catch {
    // A browser that refuses storage keeps the switch's default: shortcuts on.
  }
}
