import { useQuery } from "@tanstack/react-query";
import { type Health, healthSchema } from "../../shared/health.ts";

async function fetchHealth(): Promise<Health> {
  const response = await fetch("/api/health");
  // 503 also carries an answer: the server is up but its database isn't.
  if (!response.ok && response.status !== 503) throw new Error("The server didn't answer");
  return healthSchema.parse(await response.json());
}

export function useHealth() {
  return useQuery({ queryKey: ["health"], queryFn: fetchHealth });
}
