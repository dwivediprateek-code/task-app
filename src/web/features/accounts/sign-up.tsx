import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { isAcceptablePassword, isWellFormedEmail } from "../../../shared/account-details.ts";
import { messages } from "../../../shared/messages.ts";
import { signUpHere, useSignedIn } from "../../data/session.ts";
import { type UnsavedThoughts, useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { Button } from "../../ui/button.tsx";
import { TextField } from "../../ui/field.tsx";
import { PasswordField } from "../../ui/password-field.tsx";
import "./accounts.css";

type Problems = { email?: string; password?: string; form?: string };

function timeZoneHere(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
  } catch {
    return "UTC";
  }
}

/** AC-001.1: a new account, its five places and the first sign-in, all said in one go. */
export function SignUp({
  unsaved,
  offline = false,
}: {
  unsaved: UnsavedThoughts;
  offline?: boolean;
}) {
  const queue = useUnsavedThoughts(unsaved);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problems, setProblems] = useState<Problems>({});
  const [sending, setSending] = useState(false);
  const signedIn = useSignedIn();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending || offline) return;

    const found: Problems = {};
    if (!isWellFormedEmail(email)) found.email = messages.emailInvalid;
    if (!isAcceptablePassword(password)) found.password = messages.passwordLength;
    if (found.email || found.password) {
      setProblems(found);
      return;
    }

    setSending(true);
    setProblems({});
    const answer = await signUpHere(email, password, timeZoneHere());
    setSending(false);

    if (answer.ok) {
      // A new account never inherits thoughts waiting for another one (AC-001.11).
      unsaved.resumeFor(answer.data.account.id);
      signedIn(answer.data.account);
      return;
    }
    if (answer.code === "email_used") {
      setProblems({ email: messages.emailUsed });
      return;
    }
    if (answer.code === "invalid" && answer.fields) {
      setProblems({
        ...(answer.fields["email"] ? { email: messages.emailInvalid } : {}),
        ...(answer.fields["password"] ? { password: messages.passwordLength } : {}),
      });
      return;
    }
    setProblems({
      form: answer.code === "unreachable" ? messages.unreachable : messages.somethingWrong,
    });
  }

  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <h1>Create an account</h1>
      {queue.waiting > 0 ? (
        <p className="account-waiting">{messages.thoughtsWaitingNotice(queue.waiting)}</p>
      ) : null}
      {offline ? (
        <p id="offline-line" className="account-offline" role="status" tabIndex={-1}>
          {messages.offlineSignIn}
        </p>
      ) : null}
      <p className="account-notice">{messages.signUpNotice}</p>
      <p>Your thoughts are private to you, on every device you sign in to.</p>
      <TextField
        id="sign-up-email"
        label="Email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={setEmail}
        {...(problems.email ? { error: problems.email } : {})}
      />
      <PasswordField
        id="sign-up-password"
        label="Password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        hint="10 to 128 characters."
        {...(problems.password ? { error: problems.password } : {})}
      />
      {problems.form ? (
        <p className="account-problem" role="alert">
          {problems.form}
        </p>
      ) : null}
      <Button type="submit" disabled={sending} needsConnection={offline}>
        {sending ? "Creating…" : "Create account"}
      </Button>
      <p className="account-switch">
        Already have an account? <Link to="/sign-in">Sign in</Link>
      </p>
    </form>
  );
}
