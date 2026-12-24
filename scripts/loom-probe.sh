#!/bin/sh
# The six parts of the Loom balance report, side by side (docs/specs/LOOM_2.md). Usage: npm run probe:loom [-- random best parts pairs heroes paths]
[ $# -eq 0 ] && set -- random best parts pairs heroes paths
dir=$(mktemp -d)
status=0
pids=""
for p in "$@"; do
  KZS_LOOM_PROBE=$p npx vitest run tests/loom.probe.test.ts --disable-console-intercept >"$dir/$p.log" 2>&1 &
  pids="$pids $!"
done
for pid in $pids; do wait "$pid" || status=1; done
for p in "$@"; do if grep -q '=== Loom probe' "$dir/$p.log"; then sed -n '/=== Loom probe/,/^ ✓/p' "$dir/$p.log" | grep -v '^ ✓'; else cat "$dir/$p.log"; fi; done
rm -r "$dir"
exit $status
