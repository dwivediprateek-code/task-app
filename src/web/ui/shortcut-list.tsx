import { shortcuts } from "../../shared/shortcuts.ts";
import "./shortcut-list.css";

export function ShortcutList() {
  return (
    <ul className="shortcut-list">
      {shortcuts.map((shortcut) => (
        <li key={shortcut.description}>
          <span className="shortcut-keys">
            {shortcut.keys.map((key) =>
              key === "–" ? <span key={key}>{key}</span> : <kbd key={key}>{key}</kbd>,
            )}
          </span>
          <span>{shortcut.description}</span>
        </li>
      ))}
    </ul>
  );
}
