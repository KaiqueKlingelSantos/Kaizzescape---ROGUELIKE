#!/bin/sh
# Baseline of the whole game's balance (docs/balance). Each part runs on its own, up to four at a time.
#   npm run probe:balance -- relics heroes worlds-kaizz traversal-kaizz
cd "$(dirname "$0")/.." || exit 1
[ $# -eq 0 ] && set -- relics heroes worlds-kaizz worlds-brann worlds-vessa worlds-orin worlds-sefa worlds-ilune traversal-kaizz
printf '%s\n' "$@" | xargs -P "${KZS_BALANCE_JOBS:-4}" -I{} sh -c 'KZS_BALANCE={} npx vitest run tests/balance.probe.test.ts --disable-console-intercept 2>&1 | sed -n "/=== Balance/,/Test Files/p" | sed "/^ .*✓\|Test Files/d"'
