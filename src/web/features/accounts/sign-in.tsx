import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { messages } from "../../../shared/messages.ts";
import { signInHere, useSignedIn } from "../../data/session.ts";
import { Button } from "../../ui/button.tsx";
import { TextField } from "../../ui/field.tsx";
import { PasswordField } from "./password-field.tsx";
import "./accounts.css";

/** AC-001.2: the same answer for a wrong email and a wrong password, and nothing is lost. */
export function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const signedIn = useSignedIn();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setProblem(null);
    const answer = await signInHere(email, password);
    setSending(false);
    if (answer.ok) {
      signedIn(answer.data.account);
      return;
    }
    setProblem(
      answer.status === 401
        ? messages.wrongDetails
        : answer.code === "unreachable"
          ? messages.unreachable
          : messages.somethingWrong,
    );
  }

  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <h1>Sign in</h1>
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
      <p className="account-switch">
        New here? <Link to="/sign-up">Create an account</Link>
      </p>
    </form>
  );
}
