#!/usr/bin/env bash
# Deploys committed HEAD to prodctl with .prodctl-sha and .prodctl-commit-count (shown by `prodctl info`).
set -euo pipefail

app=authworks
root=$(git rev-parse --show-toplevel)
if [[ -n "$(git -C "$root" status --porcelain)" ]]; then
  echo "$app deploy: working tree is dirty; deploying committed HEAD ($(git -C "$root" rev-parse --short HEAD))" >&2
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git -C "$root" rev-parse HEAD >"$tmp/.prodctl-sha"
git -C "$root" rev-list --count HEAD >"$tmp/.prodctl-commit-count"
git -C "$root" archive --format=tar HEAD -o "$tmp/tree.tar"
tar --append -f "$tmp/tree.tar" -C "$tmp" .prodctl-sha .prodctl-commit-count
ssh -C -o BatchMode=yes -o IdentitiesOnly=yes contentoren-prodctl deploy "$app" <"$tmp/tree.tar"
