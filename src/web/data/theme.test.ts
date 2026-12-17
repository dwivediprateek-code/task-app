import { describe, expect, it } from "vitest";
import { createThemeStore, themeKey } from "./theme.ts";

// AC-011.10: the device decides until the switch is first used, and from then on the choice does.

function aDevice({
  stored = null,
  dark = false,
  broken = false,
}: {
  stored?: string | null;
  dark?: boolean;
  broken?: boolean;
} = {}) {
  const saved = new Map<string, string>(stored === null ? [] : [[themeKey, stored]]);
  const attributes = new Map<string, string>();
  const bars = [new Map([["content", "#ffffff"]]), new Map([["content", "#121417"]])];
  let listener: () => void = () => undefined;
  const media = {
    matches: dark,
    addEventListener: (_type: "change", next: () => void) => {
      listener = next;
    },
  };
  const env = {
    storage: () => {
      if (broken) throw new Error("SecurityError");
      return {
        getItem: (key: string) => saved.get(key) ?? null,
        setItem: (key: string, value: string) => void saved.set(key, value),
      };
    },
    media,
    root: { setAttribute: (name: string, value: string) => void attributes.set(name, value) },
    bars: () =>
      bars.map((bar) => ({
        setAttribute: (name: string, value: string) => void bar.set(name, value),
      })),
  };
  return {
    env,
    saved,
    mode: () => attributes.get("data-theme"),
    barColours: () => bars.map((bar) => bar.get("content")),
    deviceTurns(to: "light" | "dark") {
      media.matches = to === "dark";
      listener();
    },
  };
}

describe("light or dark on this device", () => {
  it.each([
    [false, "light"],
    [true, "dark"],
  ])("with nothing stored, follows the device (dark: %s)", (dark, expected) => {
    const device = aDevice({ dark });
    const store = createThemeStore(device.env);
    expect(store.current()).toBe(expected);
    expect(device.mode()).toBe(expected);
    // Each bar colour keeps its own media rule, so the browser picks.
    expect(device.barColours()).toEqual(["#ffffff", "#121417"]);
  });

  it.each([
    ["dark", false, "#121417"],
    ["light", true, "#ffffff"],
  ])("a stored %s wins over the device, bar included", (stored, dark, bar) => {
    const device = aDevice({ stored, dark });
    const store = createThemeStore(device.env);
    expect(store.current()).toBe(stored);
    expect(device.mode()).toBe(stored);
    expect(device.barColours()).toEqual([bar, bar]);
  });

  it("anything else in storage counts as nothing stored", () => {
    const device = aDevice({ stored: "sepia", dark: true });
    expect(createThemeStore(device.env).current()).toBe("dark");
  });

  it("changes at once when the device changes, until the switch is used", () => {
    const device = aDevice();
    const store = createThemeStore(device.env);
    let told = 0;
    store.subscribe(() => {
      told += 1;
    });
    device.deviceTurns("dark");
    expect(store.current()).toBe("dark");
    expect(device.mode()).toBe("dark");
    expect(told).toBe(1);
  });

  it("the switch takes the other mode, stores it, and stops following the device", () => {
    const device = aDevice();
    const store = createThemeStore(device.env);
    store.toggle();
    expect(store.current()).toBe("dark");
    expect(device.saved.get(themeKey)).toBe("dark");
    expect(device.barColours()).toEqual(["#121417", "#121417"]);
    device.deviceTurns("dark");
    device.deviceTurns("light");
    expect(store.current()).toBe("dark");
    store.toggle();
    expect(device.saved.get(themeKey)).toBe("light");
    expect(device.mode()).toBe("light");
  });

  it("tells listeners when the switch is used, and not after they leave", () => {
    const store = createThemeStore(aDevice().env);
    let told = 0;
    const leave = store.subscribe(() => {
      told += 1;
    });
    store.toggle();
    leave();
    store.toggle();
    expect(told).toBe(1);
  });

  it("still switches when the browser won't store anything", () => {
    const device = aDevice({ dark: true, broken: true });
    const store = createThemeStore(device.env);
    expect(store.current()).toBe("dark");
    store.toggle();
    expect(store.current()).toBe("light");
    expect(device.mode()).toBe("light");
    device.deviceTurns("dark");
    expect(store.current()).toBe("light");
  });
});
