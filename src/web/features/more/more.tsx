import { Link, useSearchParams } from "react-router";
import { messages } from "../../../shared/messages.ts";
import { useConnection } from "../../data/connection.ts";
import { useCounts } from "../../data/use-counts.ts";
import { Button } from "../../ui/button.tsx";
import "../../ui/count-pill.css";
import "./more.css";

const lists = [
  { label: "With others", to: "/with-others", key: "withOthers" },
  { label: "Later", to: "/later", key: "later" },
  { label: "Coming back", to: "/coming-back", key: "comingBack" },
  { label: "Done", to: "/done", key: "done" },
  { label: "Trash", to: "/trash", key: "trashed" },
] as const;

/** AC-003.9: one page for the four other lists, with counts that match them. */
export function More({ accountId }: { accountId: string }) {
  const counts = useCounts(accountId);
  const online = useConnection().online;
  const [params] = useSearchParams();
  const cameFrom = params.get("from");

  return (
    <section className="more">
      <h1>More</h1>

      {counts.isPending && !counts.data ? (
        <p className="visually-hidden" role="status">
          Loading counts…
        </p>
      ) : null}
      {online && counts.isError && counts.data ? (
        <p className="more-stale" role="status">
          These counts may be out of date.
        </p>
      ) : null}
      {counts.isError && !counts.data ? (
        !online ? (
          <div className="more-problem">
            <p role="status">{messages.notSavedOnDevice}</p>
            <Button type="button" onClick={() => void counts.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="more-problem" role="alert">
            <p>Couldn't load the counts.</p>
            <Button type="button" onClick={() => void counts.refetch()}>
              Try again
            </Button>
          </div>
        )
      ) : null}

      <ul className="more-list">
        {lists.map((list) => (
          <li key={list.to}>
            <Link
              className="more-link link-row"
              to={list.to}
              aria-current={cameFrom === list.to ? "page" : undefined}
            >
              <span>{list.label}</span>
              <span className="count-pill more-count link-row-end">
                {counts.data ? counts.data[list.key] : "—"}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <ul className="more-list more-settings">
        <li>
          <Link
            className="more-link link-row"
            to="/reset"
            aria-current={cameFrom === "/reset" ? "page" : undefined}
          >
            <span>Weekly reset</span>
          </Link>
        </li>
        <li>
          <Link
            className="more-link link-row"
            to="/settings"
            aria-current={cameFrom === "/settings" ? "page" : undefined}
          >
            <span>Settings</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
