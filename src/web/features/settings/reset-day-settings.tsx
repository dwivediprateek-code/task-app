import { useState } from "react";
import { messages } from "../../../shared/messages.ts";
import { resetDayChangeWords, weekdayNames } from "../../../shared/reset-weeks.ts";
import { useConnection } from "../../data/connection.ts";
import { settingsChanges, useSettings } from "../../data/settings.ts";
import { Button } from "../../ui/button.tsx";

/** AC-009.10 and AC-009.12: choose the weekly reset day, with waiting words until it starts. */
export function ResetDaySettings({ accountId }: { accountId: string }) {
  const settings = useSettings(accountId);
  const online = useConnection().online;
  const [pendingDay, setPendingDay] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const serverDay = settings.data?.resetDay.change?.day ?? settings.data?.resetDay.day ?? null;
  const shownDay = pendingDay ?? serverDay;

  async function applyDay(day: number) {
    if (!online && error === null) {
      document.getElementById("offline-line")?.focus();
      return;
    }
    if (saving || day < 1 || day > 7) return;
    setPendingDay(day);
    setSaving(true);
    setError(null);
    const answer = await settingsChanges.changeResetDay(day);
    setSaving(false);
    if (answer.ok) {
      setPendingDay(null);
      return;
    }
    setError("Not saved. Try again.");
  }

  if (!online && !settings.data && settings.isError) return null;
  if (settings.isPending && !settings.data) {
    return <p>Loading reset day…</p>;
  }

  const change = settings.data?.resetDay.change ?? null;
  const today = settings.data?.today ?? null;

  return (
    <div className="settings-section-body">
      <div className="field">
        <label className="field-label" htmlFor="settings-reset-day">
          Reset day
        </label>
        <select
          id="settings-reset-day"
          className="field-input settings-select"
          value={shownDay === null ? "" : String(shownDay)}
          disabled={saving || shownDay === null}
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
          onChange={(event) => void applyDay(Number(event.target.value))}
        >
          {weekdayNames.map((name, index) => (
            <option key={name} value={String(index + 1)}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {change && today ? (
        <p className="settings-reset-waiting" role="status">
          {resetDayChangeWords(change, today)}
        </p>
      ) : null}

      {error ? (
        <div className="settings-inline-error" role="alert">
          <p className="field-error">{error}</p>
          {pendingDay !== null ? (
            <Button
              type="button"
              variant="quiet"
              disabled={saving}
              onClick={() => void applyDay(pendingDay)}
            >
              {messages.tryAgain}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
