import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { messages } from "../../shared/messages.ts";
import { useSession } from "../data/session.ts";
import { SignIn } from "../features/accounts/sign-in.tsx";
import { SignUp } from "../features/accounts/sign-up.tsx";
import { Button } from "../ui/button.tsx";
import { OtherAccount } from "./other-account.tsx";
import "./app.css";

function Waiting({ children }: { children: ReactNode }) {
  return (
    <main className="waiting">
      <div className="waiting-body">{children}</div>
    </main>
  );
}

function AuthPage({ children }: { children: ReactNode }) {
  return <main className="auth">{children}</main>;
}

export function App() {
  const { state, tryAgain } = useSession();

  if (state.kind === "checking") {
    return (
      <Waiting>
        <p role="status">{messages.checking}</p>
      </Waiting>
    );
  }

  if (state.kind === "unreachable") {
    return (
      <Waiting>
        <p role="status">Not connected</p>
        <Button type="button" onClick={tryAgain}>
          {messages.tryAgain}
        </Button>
      </Waiting>
    );
  }

  if (state.kind === "other-account") return <OtherAccount account={state.account} />;

  const signedIn = state.kind === "signed-in";
  // Signed out at any screen, the sign-in form shows there, so no "return to" address is needed.
  const appScreen = (screen: ReactNode) =>
    signedIn ? (
      <div className="app">
        <header className="app-top">
          <span className="app-name">Task app</span>
        </header>
        <main className="app-main">{screen}</main>
      </div>
    ) : (
      <AuthPage>
        <SignIn />
      </AuthPage>
    );

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/unsorted" replace />} />
      <Route
        path="/sign-in"
        element={
          signedIn ? (
            <Navigate to="/unsorted" replace />
          ) : (
            <AuthPage>
              <SignIn />
            </AuthPage>
          )
        }
      />
      <Route
        path="/sign-up"
        element={
          signedIn ? (
            <Navigate to="/unsorted" replace />
          ) : (
            <AuthPage>
              <SignUp />
            </AuthPage>
          )
        }
      />
      <Route
        path="/unsorted"
        element={appScreen(
          <section className="unsorted">
            <h1>Unsorted</h1>
            <p role="status">No thoughts yet.</p>
          </section>,
        )}
      />
      <Route path="*" element={<Navigate to="/unsorted" replace />} />
    </Routes>
  );
}
