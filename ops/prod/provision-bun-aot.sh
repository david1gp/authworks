#!/usr/bin/env bash
# One-time host provisioning (run from wonder1 with root access to contentoren-server): shared Bun + bun-aot-run.
set -euo pipefail
cd /servers/contentoren-server
shared/install-bun.sh authworks
shared/install-bun-aot-run.sh
