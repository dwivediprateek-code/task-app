# Preview

**Link:** https://prateek-ubuntu.tailbfa444.ts.net:10443

It opens only on the owner's devices signed in to Tailscale, and is never public. It works while the preview is running: press **Dev** in T3 Code, or run `bash scripts/dev.sh`.

- **Try offline and the Home Screen locally:** run `bash scripts/dev.sh --built`. It serves the built screens with the service worker, manifest and version header, and updates them as files change.

Everything typed here is pretend. The live app is separate, at its own address and with its own data; see [LIVE.md](LIVE.md).

| Part | Address on this computer |
|---|---|
| Screens, which the link points to | `127.0.0.1:4310` |
| Server | `127.0.0.1:4311` |
| Database, in the container `taskapp-dev-db` | `127.0.0.1:5544` |
| Browser tests, only while they run | `127.0.0.1:4330` |

- **One preview at a time.** The link shows whichever branch is running. If a port is taken, it stops and says so.
- **One shared database.** After trying a branch that changes tables, going back to an older one can show errors. Ask before emptying it, in case the owner is using it.
- **Remove the link:** `bash scripts/preview-link.sh off 4310`. Other apps' links aren't touched.

## Account safety commands

Both run on this computer while the preview's database is running, whether the preview app is running or stopped.

- **Reset link:** `npm run password-link -- name@example.com` prints the preview copy, the account, a link that opens on the owner's own devices, and when it stops working (1 hour). Opening it doesn't use it up; setting a password does. Never paste the link into a file or a commit.
- **Remove an account:** `npm run remove-account -- name@example.com` names the account, says everything in it will be gone for good, and asks you to type the email. Anything else, or stopping the command, removes nothing.
