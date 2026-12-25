#!/usr/bin/env bash
# Fails unless the packaged app's Electron fuses keep a process from running it as plain Node.
#
# Usage: verify-packaged-electron-fuses.sh <packaged executable>
set -euo pipefail
[ $# -eq 1 ] || { echo "usage: verify-packaged-electron-fuses.sh <packaged executable>" >&2; exit 2; }
cd "$(dirname "$0")/.."
electron_fuse_states="$(npx --no-install @electron/fuses read --app "$1")"
for required_electron_fuse_state in "RunAsNode is Disabled" "EnableNodeOptionsEnvironmentVariable is Disabled" \
  "EnableNodeCliInspectArguments is Disabled" "OnlyLoadAppFromAsar is Enabled"; do
  grep -qF "$required_electron_fuse_state" <<<"$electron_fuse_states" \
    || { echo "the packaged app's Electron fuse is not '$required_electron_fuse_state'" >&2; exit 1; }
done
