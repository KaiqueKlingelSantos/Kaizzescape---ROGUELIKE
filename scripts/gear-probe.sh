#!/bin/sh
# The parts of the equipment balance report, two at a time (docs/equipment/PROJETO.md §9). Usage: npm run probe:gear [-- weapons builds ...]
[ $# -eq 0 ] && set -- weapons builds fights1 fights4 extremes1 extremes6
dir=$(mktemp -d)
export dir
printf '%s\n' "$@" | xargs -P 2 -I {} sh -c 'KZS_GEAR_PROBE={} npx vitest run tests/gear.probe.test.ts --disable-console-intercept >"$dir/{}.log" 2>&1'
status=0
for p in "$@"; do if grep -q '=== Gear probe' "$dir/$p.log"; then sed -n '/=== Gear probe/,/^ ✓/p' "$dir/$p.log" | grep -v '^ ✓'; else cat "$dir/$p.log"; status=1; fi; done
rm -r "$dir"
exit $status
