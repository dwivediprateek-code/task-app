import { QueryClient } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import {
  refreshAfterChange,
  refreshAfterPlaceChange,
  refreshAfterSettingsChange,
} from "./refresh.ts";

const account = "account-1";

test("a change refreshes tasks, one task, projects and one project", async () => {
  const client = new QueryClient();
  const cancel = vi.spyOn(client, "cancelQueries");
  const invalidate = vi.spyOn(client, "invalidateQueries");

  await refreshAfterChange(client, account);

  const cancelled = cancel.mock.calls.map((call) => call[0]?.queryKey);
  expect(cancelled).toEqual(
    expect.arrayContaining([
      ["tasks"],
      ["task", account],
      ["projects", account],
      ["project", account],
    ]),
  );
  const refreshed = invalidate.mock.calls.map((call) => call[0]?.queryKey);
  expect(refreshed).toEqual(
    expect.arrayContaining([
      ["tasks"],
      ["task", account],
      ["projects", account],
      ["project", account],
    ]),
  );
});

test("a place change refreshes places, tasks, one task, projects, one project and resets", async () => {
  const client = new QueryClient();
  const cancel = vi.spyOn(client, "cancelQueries");
  const invalidate = vi.spyOn(client, "invalidateQueries");

  await refreshAfterPlaceChange(client, account);

  for (const spy of [cancel, invalidate]) {
    const keys = spy.mock.calls.map((call) => call[0]?.queryKey);
    expect(keys).toEqual(
      expect.arrayContaining([
        ["places", account],
        ["tasks"],
        ["task", account],
        ["projects", account],
        ["project", account],
        ["resets", account],
      ]),
    );
  }
});

test("a settings change refreshes settings, tasks, one task, projects, one project and resets", async () => {
  const client = new QueryClient();
  const cancel = vi.spyOn(client, "cancelQueries");
  const invalidate = vi.spyOn(client, "invalidateQueries");

  await refreshAfterSettingsChange(client, account);

  for (const spy of [cancel, invalidate]) {
    const keys = spy.mock.calls.map((call) => call[0]?.queryKey);
    expect(keys).toEqual(
      expect.arrayContaining([
        ["settings", account],
        ["tasks"],
        ["task", account],
        ["projects", account],
        ["project", account],
        ["resets", account],
      ]),
    );
  }
});
