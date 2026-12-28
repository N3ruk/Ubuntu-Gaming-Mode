# UGM Steam client update hook

Independent of Decky and the other hook. Requires Node.js >=22.
The service monitors Steam's SharedJSContext while UGM is running. After Steam
restarts, it waits for the updater to be ready and idle, then installs the hook
again. It does not watch downloads or modify Steam files.

For a positive runtime build, the service can recognize the reviewed steamrt64
contract independently of UI bundle paths and version numbers. The fingerprint
covers the relevant live method bodies, allowing minified alias changes. An
unrecognized contract is refused unless it matches a legacy pinned profile.
Version zero still requires the installed UI and native file pins. This is a
compatibility check, not a guarantee against future changes to Valve's API.

The hook queries the official branch manifest and calls Steam's native update
path only on user action. The steamrt64 path passes CLIENT=1 and an empty OS/BIOS
recheck list. Reconnecting does not start an update or restart Steam.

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
