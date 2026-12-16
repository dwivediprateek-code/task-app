import { type ReactNode, useEffect, useRef } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { messages } from "../../shared/messages.ts";
import { taskChanges } from "../data/changes.ts";
import { useConnection } from "../data/connection.ts";
import { forgetLinkSecret } from "../data/password.ts";
import { placeChanges } from "../data/places.ts";
import { projectChanges } from "../data/project-changes.ts";
import { forgetAccountLists, queryClient } from "../data/query-client.ts";
import { refreshAfterChange } from "../data/refresh.ts";
import { resetChanges } from "../data/reset-changes.ts";
import { forgetSeenReset } from "../data/reset-session.ts";
import { clearSavedCopies } from "../data/saved-copies.ts";
import { forgetPageAccount, pageAccountNow, useSession, useSignedIn } from "../data/session.ts";
import { sorting } from "../data/sorting.ts";
import { stepDrafts } from "../data/step-drafts.ts";
import { ticking } from "../data/ticking.ts";
import { forgetToday, useToday } from "../data/today.ts";
import { unsaved } from "../data/unsaved.ts";
import { useUnsavedThoughts } from "../data/unsaved-thoughts.ts";
import { NewPassword } from "../features/accounts/new-password.tsx";
import { SignIn } from "../features/accounts/sign-in.tsx";
import { SignUp } from "../features/accounts/sign-up.tsx";
import { ComingBack } from "../features/lists/coming-back.tsx";
import { Done } from "../features/lists/done.tsx";
import { Later } from "../features/lists/later.tsx";
import { Trash } from "../features/lists/trash.tsx";
import { WithOthers } from "../features/lists/with-others.tsx";
import { More } from "../features/more/more.tsx";
import { Projects } from "../features/projects/projects.tsx";
import { Ready } from "../features/ready/ready.tsx";
import { Reset } from "../features/reset/reset.tsx";
import { Settings } from "../features/settings/settings.tsx";
import { Sorting } from "../features/sorting/sorting.tsx";
import { TaskPage } from "../features/task/task-page.tsx";
import { Unsorted } from "../features/tasks/unsorted.tsx";
import { AppLayout } from "./app-layout.tsx";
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
  const at = useLocation();
  const navigate = useNavigate();
  const wasAt = useRef<{ sorting: boolean; reset: boolean } | null>(null);

  // R-010: the sort card is one session. Leaving sorting or the reset, or moving between them,
  // closes it, so a half-filled card never follows a person to another screen.
  useEffect(() => {
    const now = {
      sorting: at.pathname.startsWith("/sort"),
      reset: at.pathname.startsWith("/reset"),
    };
    const was = wasAt.current;
    if (
      was &&
      (was.sorting || was.reset) &&
      !(was.sorting && now.sorting) &&
      !(was.reset && now.reset)
    ) {
      sorting.close();
    }
    wasAt.current = now;
    // AC-006.8: a finish screen lasts until its person goes elsewhere. A task or project opened
    // from the reset comes back to it, so those don't count as leaving.
    if (!/^\/(reset|tasks\/.|projects\/.)/.test(at.pathname)) forgetSeenReset();
  }, [at.pathname]);
  const { state, checkedAt } = useSession();
  const connected = useConnection().online;
  const becomeAccount = useSignedIn();
  const queue = useUnsavedThoughts(unsaved);
  const today = useToday();
  const shownDay = useRef<string | null>(null);
  const shownCheck = useRef<number | null>(null);

  // AC-005.11: a list left open over midnight moves to the new day within a minute, all at once.
  // The first answer only sets the day; a later change is what refreshes the lists.
  useEffect(() => {
    if (state.kind !== "signed-in") {
      shownDay.current = null;
      return;
    }
    if (shownDay.current === null) {
      shownDay.current = today;
      return;
    }
    if (shownDay.current === today) return;
    shownDay.current = today;
    void refreshAfterChange(queryClient, state.account.id);
  }, [today, state]);

  // AC-001.12: hide the first account at once, and save nothing while the browser is on another.
  // AC-010.5: signed out, a send could only be refused, so thoughts wait for the next sign-in.
  useEffect(() => {
    if (state.kind === "other-account" || state.kind === "signed-out") unsaved.pause();
  }, [state.kind]);

  // AC-007.5: a tab on the same account carries on after a reset link swaps the sessions. A save
  // refused during the swap paused its unsaved thoughts; only a fresh check resumes them, never
  // the pause itself, so it can't loop before that check answers.
  useEffect(() => {
    if (state.kind !== "signed-in") {
      shownCheck.current = null;
      return;
    }
    if (shownCheck.current === null) {
      shownCheck.current = checkedAt;
      return;
    }
    if (shownCheck.current === checkedAt) return;
    shownCheck.current = checkedAt;
    if (unsaved.getSnapshot().paused) unsaved.resumeFor(state.account.id);
  }, [checkedAt, state]);

  // A page restored from the browser's memory checks again rather than trusting what it shows.
  useEffect(() => {
    const recheck = () => void queryClient.invalidateQueries();
    window.addEventListener("pageshow", recheck);
    return () => window.removeEventListener("pageshow", recheck);
  }, []);

  // AC-010.6: the browser's online hint and coming back to the page check the session at once.
  useEffect(() => {
    const checkSession = () => void queryClient.invalidateQueries({ queryKey: ["session"] });
    const onVisible = () => {
      if (document.visibilityState === "visible") checkSession();
    };
    window.addEventListener("online", checkSession);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", checkSession);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // AC-010.5: a sign-in form that turns offline checks once more at once, in case only one
  // request failed; after that, the session's own check every 60 seconds brings it back.
  const authOffline = state.kind !== "signed-in" && !connected;
  useEffect(() => {
    if (!authOffline) return;
    void queryClient.refetchQueries({ queryKey: ["session"] }, { cancelRefetch: false });
  }, [authOffline]);

  // AC-007.5: the link's secret goes once this tab shows any other path.
  useEffect(() => {
    if (at.pathname !== "/new-password") forgetLinkSecret();
  }, [at.pathname]);

  /** Screen-only state from the previous account goes, without touching the shared device store. */
  function forgetScreenState() {
    ticking.discard();
    sorting.discard();
    taskChanges.forget();
    projectChanges.forget();
    resetChanges.forget();
    stepDrafts.forget();
    placeChanges.forget();
    // The next account brings its own day with its first answer.
    forgetToday();
  }

  /** Everything that belonged to the previous account goes, through one place (AC-001.12, AC-007.5). */
  function forgetOldAccount() {
    forgetScreenState();
    forgetAccountLists();
  }

  /** AC-010.4: confirmed sign-out removes thoughts and screen state from this device. */
  async function signedOut() {
    unsaved.discard();
    forgetScreenState();
    forgetPageAccount();
    // Do not show sign-in until the saved account and copies are gone from the device.
    await clearSavedCopies();
    // Set the session first, so the screen changes at once; then the old account's lists go.
    queryClient.setQueryData(["session"], null);
    forgetAccountLists();
  }

  // AC-007.5: the link works whoever is signed in, so this shows before checking, unreachable
  // and other account. It has no AppLayout, so no catch box.
  if (at.pathname === "/new-password") {
    return (
      <NewPassword
        unsaved={unsaved}
        onDone={(account) => {
          const previous = pageAccountNow();
          if (previous && previous.id !== account.id) forgetOldAccount();
          // AC-010.5: the same account sends waiting thoughts; another account removes them first.
          unsaved.resumeFor(account.id);
          becomeAccount(account);
          void navigate("/ready", { replace: true });
        }}
      />
    );
  }

  if (state.kind === "checking") {
    return (
      <Waiting>
        <p role="status">{messages.checking}</p>
      </Waiting>
    );
  }

  if (state.kind === "other-account") {
    return (
      <OtherAccount
        // AC-010.5: with thoughts kept on the device, Continue doesn't discard them.
        waiting={queue.heldInMemory ? queue.waiting : 0}
        onContinue={() => {
          // Continue opens the account the browser now has; thoughts not its own leave the device.
          forgetOldAccount();
          unsaved.resumeFor(state.account.id);
          becomeAccount(state.account);
          void queryClient.invalidateQueries({ queryKey: ["session"] });
        }}
      />
    );
  }

  const signedIn = state.kind === "signed-in";
  // AC-010.5: offline whether the check failed first, or the form was open when it dropped.
  const offline = state.kind === "unreachable" || (!signedIn && !connected);
  const signIn = (
    <AuthPage>
      <SignIn unsaved={unsaved} offline={offline} />
    </AuthPage>
  );

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/ready" replace />} />
      <Route path="/sign-in" element={signedIn ? <Navigate to="/ready" replace /> : signIn} />
      <Route
        path="/sign-up"
        element={
          signedIn ? (
            <Navigate to="/ready" replace />
          ) : (
            <AuthPage>
              <SignUp unsaved={unsaved} offline={offline} />
            </AuthPage>
          )
        }
      />
      <Route
        path="/ready"
        element={
          signedIn ? (
            <AppLayout account={state.account} wide>
              <Ready accountId={state.account.id} unsaved={unsaved} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/unsorted"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <Unsorted accountId={state.account.id} unsaved={unsaved} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/projects"
        element={
          signedIn ? (
            <AppLayout account={state.account} wide>
              <Projects accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/projects/:id"
        element={
          signedIn ? (
            <AppLayout account={state.account} wide>
              <Projects accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/reset"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <Reset
                accountId={state.account.id}
                atStep={false}
                renderSort={(reset) => (
                  <Sorting accountId={state.account.id} unsaved={unsaved} reset={reset} />
                )}
              />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/reset/step"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <Reset
                accountId={state.account.id}
                atStep
                renderSort={(reset) => (
                  <Sorting accountId={state.account.id} unsaved={unsaved} reset={reset} />
                )}
              />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/more"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <More accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/sort"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <Sorting accountId={state.account.id} unsaved={unsaved} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/tasks/:id"
        element={
          signedIn ? (
            <AppLayout account={state.account} wide>
              <TaskPage accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/with-others"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <WithOthers accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/later"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <Later accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/coming-back"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <ComingBack accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/done"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <Done accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/trash"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <Trash accountId={state.account.id} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route
        path="/settings"
        element={
          signedIn ? (
            <AppLayout account={state.account}>
              <Settings account={state.account} unsaved={unsaved} onSignedOut={signedOut} />
            </AppLayout>
          ) : (
            signIn
          )
        }
      />
      <Route path="*" element={<Navigate to="/ready" replace />} />
    </Routes>
  );
}
