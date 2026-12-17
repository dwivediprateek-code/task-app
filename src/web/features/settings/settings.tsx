import { useState } from "react";
import { messages } from "../../../shared/messages.ts";
import { finishedWords } from "../../../shared/reset-weeks.ts";
import { setShortcutsEnabled, shortcutsEnabled } from "../../../shared/shortcuts.ts";
import { useConnection } from "../../data/connection.ts";
import type { Account } from "../../data/session.ts";
import { signOutHere } from "../../data/session.ts";
import { useSettings } from "../../data/settings.ts";
import { type UnsavedThoughts, useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { useResetSummary } from "../../data/use-reset.ts";
import { Button } from "../../ui/button.tsx";
import { ShortcutList } from "../../ui/shortcut-list.tsx";
import { ShortcutSwitch } from "../../ui/shortcut-switch.tsx";
import { ChangePassword } from "./change-password.tsx";
import { HomeScreenSettings } from "./home-screen-settings.tsx";
import { PlacesSettings } from "./places-settings.tsx";
import { ResetDaySettings } from "./reset-day-settings.tsx";
import { TimeZoneSettings } from "./time-zone-settings.tsx";
import "./settings.css";

/**
 * AC-001.2 and AC-001.11: signing out ends this browser's session on the server. With thoughts
 * still waiting it asks first, and if the server can't be reached it says so and offers Try again.
 */
export function Settings({
  account,
  unsaved,
  onSignedOut,
}: {
  account: Account;
  unsaved: UnsavedThoughts;
  onSignedOut: () => void | Promise<void>;
}) {
  const queue = useUnsavedThoughts(unsaved);
  const online = useConnection().online;
  const settings = useSettings(account.id);
  const missingSettings = !online && !settings.data && settings.isError;
  const [asking, setAsking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [shortcutsOn, setShortcutsOn] = useState(() => shortcutsEnabled());
  const summary = useResetSummary(account.id);
  const finished = finishedWords(summary.data?.finished ?? null);
  const waitingOnly = queue.waiting - queue.refused;

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setProblem(null);
    const answer = await signOutHere();
    setSigningOut(false);
    if (answer.ok || (answer.status === 401 && answer.code === "signed_out")) {
      await onSignedOut();
      return;
    }
    setAsking(false);
    // The browser changed account underneath this page; the screen is about to say so (AC-001.12).
    if (answer.status === 409 && answer.code === "other_account") return;
    setProblem(messages.stillSignedIn);
  }

  return (
    <section className="settings">
      <h1>Settings</h1>

      {missingSettings ? (
        <div className="settings-problem">
          <p role="status">{messages.notSavedOnDevice}</p>
          <Button type="button" variant="quiet" onClick={() => void settings.refetch()}>
            {messages.tryAgain}
          </Button>
        </div>
      ) : null}

      {queue.waiting > 0 ? (
        <section className="settings-unsent" aria-label="Unsent thoughts">
          {waitingOnly > 0 ? (
            <p className="settings-status" role="status">
              {messages.thoughtsWaiting(waitingOnly)}
            </p>
          ) : null}
          {queue.refused > 0 ? (
            <p className="settings-status" role="status">
              {messages.thoughtsNotSaved(queue.refused)}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="card settings-card">
        <h2>Places</h2>
        <PlacesSettings accountId={account.id} />
      </section>

      <section className="card settings-card">
        <h2>Weekly reset</h2>
        <ResetDaySettings accountId={account.id} />
        {finished ? <p className="settings-reset">{finished}</p> : null}
      </section>

      <section className="card settings-card">
        <h2>Time zone</h2>
        <TimeZoneSettings accountId={account.id} />
      </section>

      <section className="card settings-card">
        <h2>Account</h2>
        <p className="settings-email">{account.email}</p>
        <ChangePassword email={account.email} />
      </section>

      <section className="card settings-card">
        <h2>{messages.homeScreenTitle}</h2>
        <HomeScreenSettings />
      </section>

      <section className="card settings-card">
        <h2>Keyboard shortcuts</h2>
        <ShortcutSwitch
          enabled={shortcutsOn}
          onChange={(on) => {
            setShortcutsEnabled(on);
            setShortcutsOn(on);
          }}
        />
        <ShortcutList />
      </section>

      {asking ? (
        <dialog className="sign-out-asking" open aria-labelledby="sign-out-question">
          <h2 id="sign-out-question">Sign out?</h2>
          <p>
            {queue.waiting === 1
              ? "1 thought is not saved and will be discarded."
              : `${queue.waiting} thoughts are not saved and will be discarded.`}
          </p>
          <div className="settings-row">
            <Button type="button" onClick={() => setAsking(false)}>
              Stay signed in
            </Button>
            <Button
              type="button"
              variant="quiet"
              disabled={signingOut}
              onClick={() => void signOut()}
            >
              Sign out and discard
            </Button>
          </div>
        </dialog>
      ) : (
        <Button
          type="button"
          variant="quiet"
          disabled={signingOut}
          onClick={() => {
            if (queue.waiting > 0) setAsking(true);
            else void signOut();
          }}
        >
          Sign out
        </Button>
      )}

      {problem ? (
        <div className="settings-problem" role="alert">
          <p>{problem}</p>
          <Button type="button" onClick={() => void signOut()}>
            {messages.tryAgain}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
