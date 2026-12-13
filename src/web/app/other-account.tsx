import type { Account } from "../data/session.ts";
import { useSignedIn } from "../data/session.ts";
import { Button } from "../ui/button.tsx";

/**
 * AC-001.12: this page was opened for one account and the browser now has another.
 * Everything is hidden until the person chooses to continue as the new account.
 */
export function OtherAccount({ account }: { account: Account }) {
  const signedIn = useSignedIn();
  return (
    <main className="waiting">
      <h1>This browser is signed in to another account</h1>
      <p>This page was opened for a different account, so its thoughts are hidden.</p>
      <Button type="button" onClick={() => signedIn(account)}>
        Continue
      </Button>
    </main>
  );
}
