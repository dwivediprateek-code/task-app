import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { weekdayDay } from "../../../shared/reset-weeks.ts";
import type { ResetView } from "../../data/resets.ts";
import { useToday } from "../../data/today.ts";

/**
 * AC-006.8: what a finished reset says. It names the week it counted for and the next reset day,
 * and claims only what is true now: new loose ends and stuck projects get their own links.
 */
function titlesWords(titles: readonly string[]): string {
  if (titles.length === 0) return "a step";
  if (titles.length === 1) return titles[0] as string;
  return `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}`;
}

export function ResetFinish({
  view,
  ending,
  skipped = [],
}: {
  view: ResetView;
  ending: NonNullable<ResetView["ended"]>;
  skipped?: readonly string[];
}) {
  const today = useToday();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const week = ending.weekStartsOn;

  return (
    <section className="reset-finish" aria-label={week === null ? "Reset ended" : "You're reset"}>
      <h2 ref={heading} tabIndex={-1}>
        {week === null ? "Reset ended" : "You're reset"}
      </h2>

      {week === null ? (
        <p>It doesn't count, because you skipped {titlesWords(skipped)}.</p>
      ) : ending.alreadyCounted ? (
        <p>You're reset. The week of {weekdayDay(week, today)} was already counted.</p>
      ) : (
        <p>
          You're reset. It counts for the week of {weekdayDay(week, today)}. The next one is{" "}
          {weekdayDay(view.week.nextStartsOn, today)}.
        </p>
      )}

      {view.now.looseEnds > 0 ? (
        <p>
          <Link className="button button-quiet" to="/unsorted">
            {view.now.looseEnds === 1 ? "1 new loose end" : `${view.now.looseEnds} new loose ends`}
          </Link>
        </p>
      ) : null}
      {view.now.stuck > 0 ? (
        <p>
          <Link className="button button-quiet" to="/projects">
            {view.now.stuck === 1 ? "1 project is stuck" : `${view.now.stuck} projects are stuck`}
          </Link>
        </p>
      ) : null}

      <p className="reset-actions">
        <Link className="button button-primary reset-ready" to="/ready">
          See what's ready
        </Link>
      </p>
    </section>
  );
}
