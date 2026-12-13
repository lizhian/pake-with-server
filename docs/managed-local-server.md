# Managed Local Server Extension

This fork can package a loopback web service as a desktop client. The extension is disabled for ordinary Pake builds and is compiled only when `--server-port` and `--server-command` are supplied.

## Options

| Option                          | Description                                               |
| ------------------------------- | --------------------------------------------------------- |
| `--server-port <number>`        | Loopback port to probe and manage, from 1 to 65535.       |
| `--server-command <string>`     | Foreground shell command that starts the local service.   |
| `--server-timeout <seconds>`    | Startup timeout from 1 to 3600 seconds; default `30`.     |
| `--traffic-light-x <number>`    | macOS traffic-light horizontal position.                  |
| `--traffic-light-y <number>`    | macOS traffic-light vertical position.                    |
| `--drag-region-height <number>` | Top drag-strip height; default `20`, and `0` disables it. |

`--server-port` and `--server-command` must be provided together. The target must be an HTTP or HTTPS URL using `localhost`, `127.0.0.1`, or `::1`, and its effective port must equal `--server-port`. Managed servers cannot be combined with `--multi-instance`.

At startup, the app reuses an existing listener without taking ownership. Otherwise it runs the command through the user's login shell on macOS/Linux or `cmd.exe` on Windows, then waits for the port. Hiding the window leaves an owned service running. Quitting stops only the process tree started by the app.

The command is embedded in the application. Never put passwords, tokens, or other secrets directly in `--server-command`. The command must remain in the foreground; commands that daemonize and exit cannot be managed reliably.

Traffic-light coordinates require `--hide-title-bar` and apply only to macOS. For a frameless Windows/Linux client, use `--hide-window-decorations --drag-region-height 10`.

## Pi Web

See the [Pi Web build guide](../build/pi-web/README.md) for the complete command, resources and dedicated tests.

## Fork Maintenance Boundary

`bin/extensions/options.ts` declares the flags, defaults and ranges shared by the CLI and config loader. `bin/extensions/enhancements.ts` validates option combinations and writes the runtime configuration. The builder selects the `managed-server` Cargo feature from the same validated server configuration that goes into `pake.json`.

The `src-tauri/extensions/pake-enhancements` crate handles process ownership, window settings and the optional path grant. The host registers the server after the single-instance plugin. `PakeConfig::runtime_capabilities` validates the configured origins once. Standard IPC also covers eligible apex and www aliases. The path grant covers packaged local pages and explicit entry origins only. Window settings and path opening work independently of `managed-server`.

`.github/managed-local-apps.json` lists recipe paths and generic runner targets. The Pi Web recipe lives in `build/pi-web/recipe.json`. The release workflow derives its matrix and expected artifact filenames from this data. Add another application through a recipe rather than editing the builder. Existing identifiers and release names stay stable.

All upstream tests are retained. Enhancement tests cover CLI/config mapping, native authorization and process lifecycles. `tests/integration/managed-local-app.mjs` uses one generic native fixture for ordinary builds, concurrent managed startup, CSP popups, minimized-window service survival and cleanup on exit. On macOS, `tests/integration/enhancement-open-path.mjs` uses one fixture to verify real WebView permissions and system opening with the opt-in disabled and enabled. The upstream IPC acceptance remains unchanged and runs separately once. Pi Web injection tests are maintained separately.

After syncing upstream, run:

```shell
pnpm run cli:build
pnpm exec vitest run
cd src-tauri
cargo test --locked --workspace --lib
cargo test --locked --workspace --lib --features managed-server
cargo test --locked --workspace --lib --features runtime-template
cargo test --locked --workspace --lib --features managed-server,runtime-template
cargo clippy --locked --workspace --all-targets --features managed-server,runtime-template -- -D warnings
cd ..
node tests/integration/managed-local-app.mjs
# macOS only
node tests/integration/ipc-security.mjs
node tests/integration/enhancement-open-path.mjs
```

Run these checks manually as needed. Linux native acceptance uses Xvfb and a D-Bus session.
