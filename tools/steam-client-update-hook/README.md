# UGM Steam client update hook

Independent of Decky and the other hook. Requires Node.js >=22.
This checkout supports native Steam builds **1792618285**, **1794536281** and **1797451042**
with pinned hashes and per-build API contracts. Build 1797451042 pins the split UI bundle
instead of `sp.js`. Unknown clients are rejected. No Steam files are patched.

The newer steamrt64 profile uses `GetRecheckUpdateTypes` and the separate
apply/recheck/callback arguments. Only CLIENT=1 is applied; OS/BIOS recheck lists
remain empty. Both runtime and version-zero fallback retain full-file pin checks.

Queries the official branch manifest and calls Steam's native client-only update path. A reported build 0 is identified only through pinned file hashes.

## Packaged lifecycle

The package runs `ugm-steam-client-update-hook.service` as the UGM user only during the managed
Steam session. `ugm-steam-hooks` prepares and cleans up only its own CDP marker,
migrates exact legacy checkout units and preserves custom conflicts. Use Doctor
and the user journal for status. [Usage and limits](../../docs/ugm-2.8.5/README.md).

## Optional checkout workflow

For development only, run `./tools/steam-client-update-hook/instalar.sh` as the Steam user,
without sudo. It generates a user unit with absolute paths to this checkout and
Node and enables it independently of the package lifecycle. It needs Steam CDP
already available on 127.0.0.1:8080; this standalone installer does not prepare
the marker. Do not run both checkout and packaged units concurrently. Re-run the
installer after moving the checkout. `activar.sh` and `desactivar.sh` control
that checkout unit, not package configuration. Stopping a connected hook attempts
to restore its original descriptors; a closed Steam process retains no hook.

## Checks

```sh
node --test tools/steam-client-update-hook/*.test.mjs
```

Tests cover compatibility, isolation and rollback/reconnection as applicable.
Earlier live checks confirmed update search. A complete installation with a genuinely newer client is still pending.
