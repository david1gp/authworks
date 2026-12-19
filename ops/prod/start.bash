#!/usr/bin/env bash
# Production launcher: runs the bundled server (dist/server/server.js, built by install.bash) as a `bun-aot-run`
# .aot compiled on the host into $HOME/.bun-aot, with a shared Bun JIT fallback when the wrapper is missing.
# Roll back with `Environment=BUN_AOT=0` in a user-unit drop-in.
# cwd = the release root: the server finds dist/ui there inside the .aot. The release ships no .env, so
# --no-env-file keeps the old behaviour; --console-depth=5 mirrors bunfig.toml, which a compiled program ignores.
set -euo pipefail

cd -P "$HOME/current"
entry=dist/server/server.js
if command -v bun-aot-run >/dev/null 2>&1; then
	exec bun-aot-run --name authworks --out-dir "$HOME/.bun-aot" --bun-arg --no-env-file --bun-arg --console-depth=5 -- "$entry"
fi
exec bun --no-env-file --console-depth=5 "$entry"
