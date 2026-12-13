import { Button } from "../ui/button.tsx";

/**
 * AC-001.12: this page was opened for one account and the browser now has another.
 * Everything from the first account is hidden until the person chooses to continue.
 */
export function OtherAccount({ waiting, onContinue }: { waiting: number; onContinue: () => void }) {
  const discarding =
    waiting === 0
      ? null
      : waiting === 1
        ? "1 unsaved thought will be discarded."
        : `${waiting} unsaved thoughts will be discarded.`;

  return (
    <main className="waiting">
      <div className="waiting-body">
        <h1>This browser is signed in to another account</h1>
        <p>This page was opened for a different account, so its thoughts are hidden.</p>
        {discarding ? <p>{discarding}</p> : null}
        <Button type="button" onClick={onContinue}>
          Continue
        </Button>
      </div>
    </main>
  );
}
