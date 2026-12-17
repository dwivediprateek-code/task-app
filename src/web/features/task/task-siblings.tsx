import { Link } from "react-router";

export function SiblingLinks({
  title,
  items,
  currentId,
  from,
}: {
  title: string;
  items: readonly { id: string; words: string }[];
  currentId: string;
  from?: string | undefined;
}) {
  return (
    <aside className="task-siblings" aria-label={`${title} tasks`}>
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <Link
              className="row-link"
              to={`/tasks/${item.id}`}
              state={from ? { from } : undefined}
              aria-current={item.id === currentId ? "page" : undefined}
              data-task-link={item.id}
            >
              {item.words}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
