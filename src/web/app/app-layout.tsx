import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { messages } from "../../shared/messages.ts";
import { reloadForUpdate, useAppUpdate } from "../data/app-version.ts";
import { useConnection } from "../data/connection.ts";
import { savedAccountNow } from "../data/saved-copies.ts";
import type { Account } from "../data/session.ts";
import { useSettings } from "../data/settings.ts";
import { sorting } from "../data/sorting.ts";
import { useTheme } from "../data/theme.ts";
import { ticking } from "../data/ticking.ts";
import { useToday } from "../data/today.ts";
import { unsaved } from "../data/unsaved.ts";
import { useUnsavedThoughts } from "../data/unsaved-thoughts.ts";
import { useUnsorted } from "../data/use-unsorted.ts";
import { ThoughtBox } from "../features/tasks/thought-box.tsx";
import { UnsavedStrip } from "../features/tasks/unsaved-strip.tsx";
import { Button } from "../ui/button.tsx";
import { CountPill } from "../ui/count-pill.tsx";
import { useKeyboardOpen } from "../ui/keyboard-open.ts";
import { OfflineLine } from "../ui/offline-line.tsx";
import { ThemeSwitch } from "../ui/theme-switch.tsx";
import { useMedia } from "../ui/use-media.ts";
import { MoreIcon, ProjectsIcon, ReadyIcon, UnsortedIcon } from "./menu-icons.tsx";
import { ShortcutDialog } from "./shortcut-dialog.tsx";
import { useShortcutKeys } from "./shortcuts.ts";

/** The screens reached from More. More stays the current menu item on each of them. */
const underMore = ["/with-others", "/later", "/coming-back", "/done", "/trash", "/settings"];

/** The box, the menu and the Not saved strip are on every signed-in screen (R-003). */
export function AppLayout({
  account,
  children,
  wide = false,
}: {
  account: Account;
  children: ReactNode;
  /** AC-002.7: Ready uses the full width, so five places fit side by side at 1280. */
  wide?: boolean;
}) {
  const at = useLocation();
  const queryClient = useQueryClient();
  const queue = useUnsavedThoughts(unsaved);
  const list = useUnsorted(account.id);
  // AC-010.6: the account's time zone is kept for the offline line, Settings opened or not.
  const settings = useSettings(account.id);
  const online = useConnection().online;
  const update = useAppUpdate();
  const today = useToday();
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const wasOnline = useRef(online);
  const [helpOpen, setHelpOpen] = useState(false);
  const keyboardOpen = useKeyboardOpen();
  // AC-011.10: at the foot of the menu column on a desktop, beside the catch box on a phone.
  const column = useMedia("(min-width: 720px)");
  const { dark, toggle } = useTheme();
  const modeSwitch = <ThemeSwitch dark={dark} onToggle={toggle} />;

  const showHelp = useCallback(() => setHelpOpen(true), []);
  useShortcutKeys({ onHelp: showHelp });

  // AC-010.6: "As of" is the oldest loaded active query on this screen, not counting the session.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a route change is when the active screen's queries change.
  useEffect(() => {
    function update() {
      let oldest: number | null = null;
      for (const query of queryClient.getQueryCache().getAll()) {
        if (query.queryKey.length === 1 && query.queryKey[0] === "session") continue;
        if (query.getObserversCount() === 0 || query.state.data === undefined) continue;
        const at = query.state.dataUpdatedAt;
        if (at > 0 && (oldest === null || at < oldest)) oldest = at;
      }
      setLoadedAt((now) => (now === oldest ? now : oldest));
    }
    update();
    return queryClient.getQueryCache().subscribe(update);
  }, [queryClient, at.pathname]);

  // AC-010.6: when the app answers again, the line goes and each screen that failed while
  // offline refreshes in place. Healthy answers don't refetch, or one failing route that flips
  // the connection back offline would make a loop.
  useEffect(() => {
    if (!wasOnline.current && online) {
      void queryClient.invalidateQueries({
        predicate: (query) => query.state.status === "error",
      });
    }
    wasOnline.current = online;
  }, [online, queryClient]);

  // Signed in to this page's own account again: send what was waiting (AC-001.12).
  useEffect(() => {
    unsaved.resumeFor(account.id);
    sorting.resumeFor(account.id);
    ticking.resumeFor(account.id);
  }, [account.id]);

  // A thought the list already holds came from this queue, so it isn't shown twice.
  useEffect(() => {
    if (list.data) unsaved.dropSaved(list.data.map((thought) => thought.id));
  }, [list.data]);

  // AC-010.3 and AC-010.8: closing asks only when a thought is held just in memory, or for the
  // half-typed box. Thoughts kept on the device survive a reload.
  useEffect(() => {
    function askFirst(event: BeforeUnloadEvent) {
      if (!(queue.heldInMemory && queue.waiting > 0) && queue.draft === "") return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", askFirst);
    return () => window.removeEventListener("beforeunload", askFirst);
  }, [queue.heldInMemory, queue.waiting, queue.draft]);

  const queued = new Set(queue.queue.map((thought) => thought.id));
  const saved = (list.data ?? []).filter((thought) => !queued.has(thought.id)).length;
  const count = saved + queue.waiting;

  return (
    <div
      className={`app${
        at.pathname === "/sort" || at.pathname === "/reset/step" ? " app-sorting" : ""
      }${at.pathname.startsWith("/reset") ? " app-reset" : ""}${
        at.pathname === "/reset/step" ? " app-reset-step" : ""
      }${keyboardOpen ? " app-keyboard" : ""}`}
    >
      {/* D-122: the menu comes first in the page, so on a desktop Tab reaches it before the box. */}
      <nav className="app-menu" aria-label="Main">
        <Link to="/ready" aria-current={at.pathname === "/ready" ? "page" : undefined}>
          <ReadyIcon />
          <span className="app-menu-word">Ready</span>
        </Link>
        <Link to="/unsorted" aria-current={at.pathname === "/unsorted" ? "page" : undefined}>
          <UnsortedIcon />
          <span className="app-menu-word">Unsorted</span>
          {/* The link is still called "Unsorted (5)"; the pill is the same number, for the eye,
              and there is none when nothing is waiting. */}
          <span className="visually-hidden"> ({count})</span>
          {count > 0 ? <CountPill count={count} className="app-menu-count" /> : null}
        </Link>
        <Link
          to="/projects"
          aria-current={at.pathname.startsWith("/projects") ? "page" : undefined}
        >
          <ProjectsIcon />
          <span className="app-menu-word">Projects</span>
        </Link>
        <Link
          to={
            underMore.includes(at.pathname)
              ? `/more?from=${encodeURIComponent(at.pathname)}`
              : "/more"
          }
          aria-current={
            at.pathname === "/more" ||
            underMore.includes(at.pathname) ||
            at.pathname.startsWith("/reset")
              ? "page"
              : undefined
          }
        >
          <MoreIcon />
          <span className="app-menu-word">More</span>
        </Link>
        {column ? modeSwitch : null}
      </nav>
      <header className="app-top">
        <ThoughtBox unsaved={unsaved} />
        {column ? null : modeSwitch}
        <UnsavedStrip unsaved={unsaved} />
        {!online ? (
          <OfflineLine
            loadedAt={loadedAt}
            timeZone={settings.data?.timeZone ?? savedAccountNow()?.timeZone ?? "UTC"}
            today={today}
          />
        ) : null}
        {update.ready ? (
          <div className="app-update">
            <p role="status">{messages.updateReady}</p>
            <Button type="button" variant="quiet" onClick={reloadForUpdate}>
              Reload
            </Button>
          </div>
        ) : null}
      </header>
      <main className={`app-main${wide ? " app-main-wide" : ""}`}>{children}</main>
      <ShortcutDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
