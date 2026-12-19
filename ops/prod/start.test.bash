#!/usr/bin/env bash
# Launcher test: AOT via bun-aot-run when present, JIT fallback otherwise; both from the release root.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/home/releases/r1"
ln -s "$tmp/home/releases/r1" "$tmp/home/current"
for command in bun bun-aot-run; do
	printf '#!/bin/bash\nprintf "%%s\\n" "$(basename "$0")" "$PWD" "$@"\n' >"$tmp/bin/$command"
	chmod +x "$tmp/bin/$command"
done
release="$(cd -P "$tmp/home/releases/r1" && pwd)"
run() { env -i HOME="$tmp/home" PATH="$tmp/bin:/usr/bin:/bin" bash "$root/ops/prod/start.bash"; }
output="$(run)"
expected="bun-aot-run
$release
--name
authworks
--out-dir
$tmp/home/.bun-aot
--bun-arg
--no-env-file
--bun-arg
--console-depth=5
--
dist/server/server.js"
[[ "$output" == "$expected" ]] || { printf 'unexpected AOT output:\n%s\n' "$output" >&2; exit 1; }
rm "$tmp/bin/bun-aot-run"
output="$(run)"
expected="bun
$release
--no-env-file
--console-depth=5
dist/server/server.js"
[[ "$output" == "$expected" ]] || { printf 'unexpected JIT output:\n%s\n' "$output" >&2; exit 1; }
echo 'launcher AOT and JIT fallback passed'
