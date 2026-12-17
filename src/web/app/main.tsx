import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "../ui/tokens.css";
import "../ui/screen.css";
import "../ui/rows.css";
import "../ui/link-row.css";
import "../ui/card.css";
import "../ui/segmented.css";
import { registerServiceWorker } from "../data/app-version.ts";
import { deviceStore } from "../data/device-store.ts";
import { takeLinkSecret } from "../data/password.ts";
import { queryClient } from "../data/query-client.ts";
import { loadSavedCopies, startSavedCopies } from "../data/saved-copies.ts";
import { theme } from "../data/theme.ts";
import { App } from "./app.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");

// AC-010.8: ask for storage that survives pressure where the browser offers it; the answer
// changes nothing on screen. Opening the store now lets a browser that refuses it fall back.
if (typeof navigator.storage?.persist === "function") {
  void navigator.storage.persist().catch(() => false);
}
void deviceStore.start();

// AC-011.10: every screen, sign in included, follows the mode from here on.
theme();

// AC-007.5: take the reset link's secret out of the address before the router sees it.
takeLinkSecret();

// AC-002.4: a router makes it possible to ask before Back and menu links leave a changed card.
const router = createBrowserRouter([{ path: "*", element: <App /> }]);

// AC-010.6 (N-001): screens open from their saved copies before the first render, giving up
// after 300 ms so dead Wi-Fi can never hold the screen.
const timeout = new Promise<void>((resolve) => setTimeout(resolve, 300));
await Promise.race([loadSavedCopies().then(() => undefined), timeout]);
startSavedCopies();

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

// AC-010.10: register the offline files after the first screen has shown.
if (import.meta.env.PROD) setTimeout(() => void registerServiceWorker(), 0);
