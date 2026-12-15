import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "../ui/tokens.css";
import { takeLinkSecret } from "../data/password.ts";
import { queryClient } from "../data/query-client.ts";
import { App } from "./app.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");

// AC-007.5: take the reset link's secret out of the address before the router sees it.
takeLinkSecret();

// AC-002.4: a router makes it possible to ask before Back and menu links leave a changed card.
const router = createBrowserRouter([{ path: "*", element: <App /> }]);

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
