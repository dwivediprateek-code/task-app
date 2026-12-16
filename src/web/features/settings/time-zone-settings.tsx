import { useMemo, useState } from "react";
import { messages } from "../../../shared/messages.ts";
import { weekdayDay } from "../../../shared/reset-weeks.ts";
import { useConnection } from "../../data/connection.ts";
import { settingsChanges, useSettings } from "../../data/settings.ts";
import { browserZoneName, sameZone, zoneChoices } from "../../data/time-zones.ts";
import { Button } from "../../ui/button.tsx";

/** AC-009.9 and AC-009.12: choose the account's time zone and show today in it. */
export function TimeZoneSettings({ accountId }: { accountId: string }) {
  const settings = useSettings(accountId);
  const online = useConnection().online;
  const [pendingZone, setPendingZone] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deviceZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const currentZone = settings.data?.timeZone ?? "";
  const shownZone = currentZone || pendingZone ? browserZoneName(pendingZone ?? currentZone) : "";
  const zones = useMemo(
    () => zoneChoices([currentZone, pendingZone, deviceZone]),
    [currentZone, pendingZone, deviceZone],
  );

  async function applyZone(zone: string) {
    if (!online && error === null) {
      document.getElementById("offline-line")?.focus();
      return;
    }
    if (saving || !zone) return;
    setPendingZone(zone);
    setSaving(true);
    setError(null);
    const answer = await settingsChanges.changeTimeZone(zone);
    setSaving(false);
    if (answer.ok) {
      setPendingZone(null);
      return;
    }
    setError(
      answer.code === "unknown_time_zone" ? "Choose a known time zone." : "Not saved. Try again.",
    );
  }

  if (!online && !settings.data && settings.isError) return null;
  if (settings.isPending && !settings.data) {
    return <p>Loading time zone…</p>;
  }

  const today = settings.data?.today;
  const differsFromDevice = Boolean(
    deviceZone && currentZone && !sameZone(deviceZone, currentZone),
  );

  return (
    <div className="settings-section-body">
      <div className="field">
        <label className="field-label" htmlFor="settings-time-zone">
          Time zone
        </label>
        <select
          id="settings-time-zone"
          className="field-input settings-select"
          value={shownZone}
          disabled={saving || !shownZone}
          aria-disabled={!online || undefined}
          aria-describedby={!online ? "offline-line" : undefined}
          onMouseDown={(event) => {
            if (!online) {
              event.preventDefault();
              document.getElementById("offline-line")?.focus();
            }
          }}
          onKeyDown={(event) => {
            if (!online && ["ArrowDown", "ArrowUp", " ", "Enter"].includes(event.key)) {
              event.preventDefault();
              document.getElementById("offline-line")?.focus();
            }
          }}
          onChange={(event) => void applyZone(event.target.value)}
        >
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      </div>

      {today ? <p className="settings-today">Today is {weekdayDay(today, today)}.</p> : null}

      {differsFromDevice ? (
        <Button
          type="button"
          variant="quiet"
          disabled={saving}
          needsConnection={!online}
          onClick={() => void applyZone(deviceZone)}
        >
          Use this device's zone ({deviceZone})
        </Button>
      ) : null}

      {error ? (
        <div className="settings-inline-error" role="alert">
          <p className="field-error">{error}</p>
          {pendingZone ? (
            <Button
              type="button"
              variant="quiet"
              disabled={saving}
              onClick={() => void applyZone(pendingZone)}
            >
              {messages.tryAgain}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
