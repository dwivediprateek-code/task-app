import { useMemo, useState } from "react";
import { messages } from "../../../shared/messages.ts";
import { weekdayDay } from "../../../shared/reset-weeks.ts";
import { settingsChanges, useSettings } from "../../data/settings.ts";
import { Button } from "../../ui/button.tsx";

function supportedZones(extras: readonly (string | undefined)[]): string[] {
  const list = Intl.supportedValuesOf("timeZone");
  const missing = extras.filter(
    (zone): zone is string => typeof zone === "string" && zone.length > 0 && !list.includes(zone),
  );
  return missing.length > 0 ? [...new Set(missing), ...list] : list;
}

/** AC-009.9 and AC-009.12: choose the account's time zone and show today in it. */
export function TimeZoneSettings({ accountId }: { accountId: string }) {
  const settings = useSettings(accountId);
  const [pendingZone, setPendingZone] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deviceZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const currentZone = settings.data?.timeZone ?? "";
  const shownZone = pendingZone ?? currentZone;
  const zones = useMemo(
    () => supportedZones([currentZone, pendingZone ?? undefined, deviceZone]),
    [currentZone, pendingZone, deviceZone],
  );

  async function applyZone(zone: string) {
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

  if (settings.isPending && !settings.data) {
    return <p>Loading time zone…</p>;
  }

  const today = settings.data?.today;
  const differsFromDevice = Boolean(deviceZone && currentZone && deviceZone !== currentZone);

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
