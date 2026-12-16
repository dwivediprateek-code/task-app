import { messages } from "../../shared/messages.ts";
import "./offline-line.css";

function dayInZone(moment: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(moment));
  const find = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${find("year")}-${find("month")}-${find("day")}`;
}

function timeInZone(moment: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(moment));
}

function dayWords(moment: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(new Date(moment));
  const find = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${find("weekday")} ${find("day")} ${find("month")}`;
}

/** AC-010.6: the one offline line at the top of every signed-in screen. */
export function OfflineLine({
  loadedAt,
  timeZone,
  today,
}: {
  loadedAt: number | null;
  timeZone: string;
  today: string;
}) {
  let when: string | null = null;
  if (loadedAt !== null) {
    const time = timeInZone(loadedAt, timeZone);
    when =
      dayInZone(loadedAt, timeZone) === today ? time : `${dayWords(loadedAt, timeZone)}, ${time}`;
  }
  return (
    <p id="offline-line" className="offline-line" role="status" tabIndex={-1}>
      {messages.offlineAsOf(when)}
    </p>
  );
}
