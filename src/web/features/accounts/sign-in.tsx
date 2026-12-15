import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { messages } from "../../../shared/messages.ts";
import { signInHere, useSignedIn } from "../../data/session.ts";
import { type UnsavedThoughts, useUnsavedThoughts } from "../../data/unsaved-thoughts.ts";
import { Button } from "../../ui/button.tsx";
import { TextField } from "../../ui/field.tsx";
import { PasswordField } from "../../ui/password-field.tsx";
import "./accounts.css";

/**
 * AC-001.2 and AC-001.11: the same answer for a wrong email and a wrong password, and thoughts
 * waiting from an ended session are saved when the same account signs in.
 */
export function SignIn({ unsaved }: { unsaved: UnsavedThoughts }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const signedIn = useSignedIn();
  const queue = useUnsavedThoughts(unsaved);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setProblem(null);
    const answer = await signInHere(email, password);
    setSending(false);
    if (answer.ok) {
      // The same account resumes the queue; another account empties it (AC-001.11).
      unsaved.resumeFor(answer.data.account.id);
      signedIn(answer.data.account);
      return;
    }
    setProblem(
      answer.status === 401
        ? messages.wrongDetails
        : answer.code === "paused" && answer.minutes !== undefined
          ? messages.signInPaused(answer.minutes)
          : answer.code === "unreachable"
            ? messages.unreachable
            : messages.somethingWrong,
    );
  }

  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <h1>Sign in</h1>
      {queue.waiting > 0 ? (
        <p className="account-waiting">
          {queue.waiting === 1
            ? "1 thought is waiting. Signing in to the same account saves it. Signing in to another account discards it."
            : `${queue.waiting} thoughts are waiting. Signing in to the same account saves them. Signing in to another account discards them.`}
        </p>
      ) : null}
      <TextField
        id="sign-in-email"
        label="Email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={setEmail}
      />
      <PasswordField
        id="sign-in-password"
        label="Password"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
      />
      {problem ? (
        <p className="account-problem" role="alert">
          {problem}
        </p>
      ) : null}
      <Button type="submit" disabled={sending}>
        {sending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="account-help">{messages.passwordHelp}</p>
      <p className="account-switch">
        New here? <Link to="/sign-up">Create an account</Link>
      </p>
    </form>
  );
}
