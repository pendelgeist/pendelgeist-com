#!/usr/bin/env bash
# Every check a pull request has to pass. CI runs this same script, so a pass
# here is a pass there. Works from a fresh clone; needs only Node and npm.
cd "$(dirname "$0")/.." || exit 1
export WRANGLER_SEND_METRICS=false

failed=()
run() {
  local name=$1
  shift
  echo "== $name"
  "$@" || failed+=("$name")
}

if [ ! -d node_modules ]; then
  npm ci || exit 1
fi

run "tests" npm test
# The tests import src/ straight into Node, so only this shows that the Worker still bundles.
run "worker bundle" npx wrangler deploy --dry-run

if [ ${#failed[@]} -gt 0 ]; then
  echo "FAILED: ${failed[*]}"
  exit 1
fi
echo "All checks passed."
