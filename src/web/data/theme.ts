import { useSyncExternalStore } from "react";

/**
 * AC-011.10: light or dark, kept on this device and nowhere else. Until the switch is first used
 * the device's own setting decides. public/theme.js does the same before the first paint.
 */
export type Theme = "light" | "dark";

/** public/theme.js reads the same key. */
export const themeKey = "taskapp-theme";

/** The browser bar on a phone takes the page's background. */
const barColours: Record<Theme, string> = { light: "#ffffff", dark: "#121417" };

type Env = {
  /** Called inside try/catch: some private windows throw on the property itself. */
  storage: () => Pick<Storage, "getItem" | "setItem">;
  media: { matches: boolean; addEventListener: (type: "change", listener: () => void) => void };
  root: Pick<Element, "setAttribute">;
  bars: () => Iterable<Pick<Element, "setAttribute">>;
};

export type ThemeStore = {
  current: () => Theme;
  toggle: () => void;
  subscribe: (listener: () => void) => () => void;
};

function stored(env: Env): Theme | null {
  try {
    const value = env.storage().getItem(themeKey);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export function createThemeStore(env: Env): ThemeStore {
  // Held in memory too, so the switch still works when the browser won't store anything.
  let chosen = stored(env);
  const listeners = new Set<() => void>();
  const current = (): Theme => chosen ?? (env.media.matches ? "dark" : "light");

  function apply() {
    env.root.setAttribute("data-theme", current());
    // Until a mode is chosen, index.html's two bar colours keep their own media rules.
    if (chosen === null) return;
    for (const bar of env.bars()) bar.setAttribute("content", barColours[chosen]);
  }

  function changed() {
    apply();
    for (const listener of listeners) listener();
  }

  env.media.addEventListener("change", () => {
    if (chosen === null) changed();
  });
  apply();

  return {
    current,
    toggle() {
      chosen = current() === "dark" ? "light" : "dark";
      try {
        env.storage().setItem(themeKey, chosen);
      } catch {
        // Nothing to tell anyone: the choice holds in memory until the tab closes.
      }
      changed();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

let store: ThemeStore | null = null;

/** The one store for this page, made on first use so tests can import this file without a window. */
export function theme(): ThemeStore {
  store ??= createThemeStore({
    storage: () => window.localStorage,
    media: window.matchMedia("(prefers-color-scheme: dark)"),
    root: document.documentElement,
    bars: () => document.querySelectorAll('meta[name="theme-color"]'),
  });
  return store;
}

export function useTheme(): { dark: boolean; toggle: () => void } {
  const { current, toggle, subscribe } = theme();
  return { dark: useSyncExternalStore(subscribe, current) === "dark", toggle };
}
