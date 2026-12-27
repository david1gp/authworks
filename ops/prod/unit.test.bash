#!/usr/bin/env bash
# Unit contract: Bun AOT ExecStart from the release root, runtime env from prodctl, no launcher wrapper.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
unit="$here/systemd/authworks.service"
grep -Fx 'WorkingDirectory=%h/current' "$unit"
grep -Fx 'ExecStart=/usr/local/bin/bun --aot-program-file .bun-aot/authworks.aot' "$unit"
grep -Fx 'EnvironmentFile=-%h/current/.prodctl-runtime.env' "$unit"
grep -Fx 'Environment=BUN_OPTIONS=--dns-result-order=ipv4first' "$unit"
if grep -q 'start.bash' "$unit"; then echo 'unit still starts the wrapper' >&2; exit 1; fi
grep -Fx 'BUN_AOT_ENTRY=dist/server/server.js' "$here/prodctl.env"
grep -Fx 'BUN_AOT_COMPILE_ARGS=--compile-exec-argv=--no-env-file --compile-exec-argv=--console-depth=5' "$here/prodctl.env"
echo 'unit.test.bash: ok'
