import { type FormEvent, useEffect, useRef, useState } from "react";
import { isAcceptablePassword } from "../../../shared/account-details.ts";
import { messages } from "../../../shared/messages.ts";
import { useConnection } from "../../data/connection.ts";
import { changePasswordHere } from "../../data/password.ts";
import { Button } from "../../ui/button.tsx";
import { PasswordField } from "../../ui/password-field.tsx";

/** AC-007.1 and AC-007.2: change the password from Settings, keeping this browser signed in. */
export function ChangePassword({ email }: { email: string }) {
  const online = useConnection().online;
  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const focusAfterClose = useRef(false);

  useEffect(() => {
    if (!open) return;
    document.getElementById("change-password-current")?.focus();
  }, [open]);

  useEffect(() => {
    if (!focusAfterClose.current || open || sending) return;
    focusAfterClose.current = false;
    document.getElementById("change-password-button")?.focus();
  }, [open, sending]);

  function openForm() {
    setCurrentError(null);
    setNewError(null);
    setProblem(null);
    setChanged(false);
    setOpen(true);
  }

  function closeForm() {
    setCurrentError(null);
    setNewError(null);
    setProblem(null);
    setCurrentPassword("");
    setNewPassword("");
    setOpen(false);
    focusAfterClose.current = true;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    // AC-007.2: two presses in one moment send once. Sending again after a failure is a new try.
    if (sendingRef.current) return;
    setCurrentError(null);
    setNewError(null);
    setProblem(null);

    // AC-007.2: the length is checked first, so a wrong length is never a try at the current one.
    if (!isAcceptablePassword(newPassword)) {
      setNewError(messages.passwordLength);
      return;
    }

    sendingRef.current = true;
    setSending(true);
    const answer = await changePasswordHere(currentPassword, newPassword);
    sendingRef.current = false;
    setSending(false);

    if (answer.ok) {
      setCurrentPassword("");
      setNewPassword("");
      setChanged(true);
      focusAfterClose.current = true;
      setOpen(false);
      return;
    }
    if (answer.status === 401 && answer.code === "signed_out") {
      // A reset link may have signed this browser in to the same account, so the screen stays
      // here; if the session really ended, the screen changes to Sign in instead.
      setCurrentError(messages.currentPasswordWrong);
      return;
    }
    if (answer.status === 409 && answer.code === "other_account") return;
    if (answer.status === 422 && answer.fields?.["newPassword"]) {
      setNewError(messages.passwordLength);
      return;
    }
    if (answer.status === 422 && answer.fields?.["currentPassword"]) {
      setCurrentError(messages.currentPasswordWrong);
      return;
    }
    if (answer.code === "paused" && answer.minutes !== undefined) {
      setProblem(messages.changePaused(answer.minutes));
      return;
    }
    if (answer.code === "unreachable" || answer.code === "error" || answer.code === "unexpected") {
      setProblem(messages.changeUnconfirmed);
      return;
    }
    setProblem(messages.somethingWrong);
  }

  return (
    <div className="settings-change-password">
      <Button
        id="change-password-button"
        type="button"
        variant="quiet"
        disabled={sending}
        needsConnection={!online}
        aria-expanded={open}
        {...(open ? { "aria-controls": "change-password-form" } : {})}
        onClick={() => (open ? closeForm() : openForm())}
      >
        Change password
      </Button>
      <p className="settings-status" role="status">
        {changed ? messages.passwordChanged : ""}
      </p>
      {open ? (
        <form
          id="change-password-form"
          className="change-password-form"
          onSubmit={submit}
          noValidate
        >
          {/* Password managers know which account this is for. */}
          <input type="text" autoComplete="username" value={email} readOnly hidden />
          <PasswordField
            id="change-password-current"
            label="Current password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
            readOnly={!online}
            {...(currentError ? { error: currentError } : {})}
          />
          <PasswordField
            id="change-password-new"
            label="New password"
            autoComplete="new-password"
            value={newPassword}
            onChange={setNewPassword}
            readOnly={!online}
            {...(newError ? { error: newError } : {})}
          />
          {problem ? (
            <div className="settings-problem" role="alert">
              <p>{problem}</p>
            </div>
          ) : null}
          <div className="settings-row">
            <Button type="submit" disabled={sending} needsConnection={!online && problem === null}>
              Save password
            </Button>
            <Button type="button" variant="quiet" disabled={sending} onClick={closeForm}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
