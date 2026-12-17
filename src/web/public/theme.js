// AC-011.10: sets light or dark before the first paint, so no screen flashes the other mode.
// Loaded in <head> with no defer. src/web/data/theme.ts does the same once the app is running.
(() => {
  var chosen = null;
  try {
    chosen = window.localStorage.getItem("taskapp-theme");
  } catch (_) {
    // Some private windows refuse storage. The device's own setting decides.
  }
  if (chosen !== "light" && chosen !== "dark") chosen = null;
  var dark = chosen ? chosen === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  if (!chosen) return;
  document.querySelectorAll('meta[name="theme-color"]').forEach((bar) => {
    bar.setAttribute("content", dark ? "#121417" : "#ffffff");
  });
})();
