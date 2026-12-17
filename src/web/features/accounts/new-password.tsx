import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { isAcceptablePassword } from "../../../shared/account-details.ts";
import { messages } from "../../../shared/messages.ts";
import { useConnection } from "../../data/connection.ts";
import {
  checkLinkSecret,
  forgetLinkSecret,
  linkSecretNow,
  savePasswordWithLink,
  takeLinkSecret,
} from "../../data/password.ts";
import type { Account } from "../../data/session.ts";
import { type UnsavedThoughts, useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { Button } from "../../ui/button.tsx";
import { PasswordField } from "../../ui/password-field.tsx";
import "./accounts.css";

type Stage =
  | { kind: "checking" }
  | { kind: "unreachable" }
  | { kind: "open_problem" }
  | { kind: "dead" }
  | { kind: "ready"; email: string };

/**
 * AC-007.5 and AC-007.6: opened only by a reset link, whoever is signed in. It has no catch box.
 * The secret stays in this tab until the password is set, the server says the link ended, or
 * app.tsx shows another path.
 */
export function NewPassword({
  unsaved,
  onDone,
}: {
  unsaved: UnsavedThoughts;
  onDone: (account: Account) => void;
}) {
  const queue = useUnsavedThoughts(unsaved);
  // AC-010.5: a form already open goes offline in place when the connection drops.
  const connected = useConnection().online;
  const [stage, setStage] = useState<Stage>({ kind: "checking" });
  const [attempt, setAttempt] = useState(0);
  const [newPassword, setNewPassword] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const attemptRef = useRef(0);

  // Opening a second link in the same tab only changes the part after #, without a reload.
  useEffect(() => {
    const onHashChange = () => {
      attemptRef.current += 1;
      takeLinkSecret();
      setAttempt((value) => value + 1);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt is the trigger for checking again, not a value the effect reads.
  useEffect(() => {
    let cancelled = false;
    async function check() {
      const secret = linkSecretNow();
      setStage({ kind: "checking" });
      setNewPassword("");
      setFieldError(null);
      setProblem(null);
      setUnconfirmed(false);
      sendingRef.current = false;
      setSending(false);
      if (secret === null) {
        setStage({ kind: "dead" });
        return;
      }
      const answer = await checkLinkSecret(secret);
      if (cancelled) return;
      if (answer.ok) {
        setStage({ kind: "ready", email: answer.data.email });
        return;
      }
      if (answer.status === 410 || answer.code === "link_ended") {
        forgetLinkSecret();
        setStage({ kind: "dead" });
        return;
      }
      if (answer.code === "unreachable") {
        setStage({ kind: "unreachable" });
        return;
      }
      setStage({ kind: "open_problem" });
    }
    void check();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    if (stage.kind !== "unreachable") return;
    const retry = () => setAttempt((value) => value + 1);
    const timer = setInterval(retry, 60_000);
    window.addEventListener("online", retry);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", retry);
    };
  }, [stage.kind]);

  async function save(retry = false) {
    // AC-007.6: two presses in one moment send once. Try again sends the same again, and is
    // itself the check that the connection is back, so it isn't held offline.
    if (sendingRef.current || (!connected && !retry)) return;
    const secret = linkSecretNow();
    if (secret === null) {
      setStage({ kind: "dead" });
      return;
    }
    setFieldError(null);
    setProblem(null);

    if (!isAcceptablePassword(newPassword)) {
      setUnconfirmed(false);
      setFieldError(messages.passwordLength);
      return;
    }

    const startedAttempt = attemptRef.current;
    sendingRef.current = true;
    setSending(true);
    const answer = await savePasswordWithLink(secret, newPassword);
    // A second link opened while this was on its way owns the tab now.
    if (attemptRef.current !== startedAttempt || linkSecretNow() !== secret) return;
    sendingRef.current = false;
    setSending(false);

    if (answer.ok) {
      forgetLinkSecret();
      onDone(answer.data.account);
      return;
    }
    if (answer.status === 410 || answer.code === "link_ended") {
      forgetLinkSecret();
      setStage({ kind: "dead" });
      return;
    }
    if (answer.status === 422 && answer.fields?.["newPassword"]) {
      setUnconfirmed(false);
      setFieldError(messages.passwordLength);
      return;
    }
    if (answer.code === "unreachable" || answer.code === "error" || answer.code === "unexpected") {
      setUnconfirmed(true);
      setProblem(messages.linkUnconfirmed);
      return;
    }
    setUnconfirmed(false);
    setProblem(messages.somethingWrong);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save();
  }

  if (stage.kind === "checking") {
    return (
      <main className="waiting">
        <div className="waiting-body">
          <p role="status">Checking your link</p>
        </div>
      </main>
    );
  }

  if (stage.kind === "unreachable") {
    return (
      <main className="waiting">
        <div className="waiting-body">
          {queue.waiting > 0 ? (
            <p className="account-waiting">{messages.thoughtsWaitingNotice(queue.waiting)}</p>
          ) : null}
          <p role="status">Not connected</p>
          <p id="offline-line" role="status" tabIndex={-1}>
            {messages.offlineSignIn}
          </p>
          <Button type="button" onClick={() => setAttempt((value) => value + 1)}>
            {messages.tryAgain}
          </Button>
        </div>
      </main>
    );
  }

  if (stage.kind === "open_problem") {
    return (
      <main className="waiting">
        <div className="waiting-body">
          <p role="alert">{messages.somethingWrong}</p>
          <Button type="button" onClick={() => setAttempt((value) => value + 1)}>
            {messages.tryAgain}
          </Button>
          <p className="account-switch">
            <Link className="button button-quiet" to="/sign-in">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    );
  }

  if (stage.kind === "dead") {
    return (
      <main className="auth">
        <div className="account-form">
          <h1>Choose a new password</h1>
          <p className="account-problem" role="alert">
            {messages.linkEnded}
          </p>
          <p className="account-switch">
            <Link className="button button-quiet" to="/sign-in">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth">
      <form id="new-password-form" className="account-form" onSubmit={submit} noValidate>
        <h1>Choose a new password</h1>
        {queue.waiting > 0 ? (
          <p className="account-waiting">{messages.thoughtsWaitingNotice(queue.waiting)}</p>
        ) : null}
        {!connected ? (
          <p id="offline-line" className="account-offline" role="status" tabIndex={-1}>
            {messages.offlineSignIn}
          </p>
        ) : null}
        <p>For {stage.email}</p>
        {/* Password managers know which account this is for. */}
        <input type="text" autoComplete="username" value={stage.email} readOnly hidden />
        <PasswordField
          id="new-password-value"
          label="New password"
          autoComplete="new-password"
          value={newPassword}
          onChange={setNewPassword}
          hint="10 to 128 characters."
          {...(fieldError ? { error: fieldError } : {})}
        />
        {problem ? (
          <p className="account-problem" role="alert">
            {problem}
          </p>
        ) : null}
        {unconfirmed ? (
          <div className="account-row">
            <Button type="button" disabled={sending} onClick={() => void save(true)}>
              {messages.tryAgain}
            </Button>
            <p className="account-switch">
              <Link className="button button-quiet" to="/sign-in">
                Sign in
              </Link>
            </p>
          </div>
        ) : (
          <Button type="submit" disabled={sending} needsConnection={!connected}>
            Save password
          </Button>
        )}
      </form>
    </main>
  );
}
