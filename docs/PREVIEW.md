# Preview

**Link:** https://prateek-ubuntu.tailbfa444.ts.net:10443

It opens only on the owner's devices signed in to Tailscale, and is never public. It works while the preview is running: press **Dev** in T3 Code, or run `bash scripts/dev.sh`.

Everything typed here is pretend. The live app comes with feature 008, at its own address and with its own data.

| Part | Address on this computer |
|---|---|
| Screens, which the link points to | `127.0.0.1:4310` |
| Server | `127.0.0.1:4311` |
| Database, in the container `taskapp-dev-db` | `127.0.0.1:5544` |
| Browser tests, only while they run | `127.0.0.1:4330` |

- **One preview at a time.** The link shows whichever branch is running. If a port is taken, it stops and says so.
- **One shared database.** After trying a branch that changes tables, going back to an older one can show errors. Ask before emptying it, in case the owner is using it.
- **Remove the link:** `bash scripts/preview-link.sh off 4310`. Other apps' links aren't touched.
