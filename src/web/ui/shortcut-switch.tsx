import "./shortcut-switch.css";

export function ShortcutSwitch({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="shortcut-switch">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>Keyboard shortcuts on this device</span>
    </label>
  );
}
