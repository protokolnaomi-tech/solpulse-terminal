#!/usr/bin/env bash
# Verifies every submission claim against a file in THIS repository.
# Usage: bash audit_submission.sh   (exit 0 = all claims backed, exit 1 = a claim has no evidence)
set -u
fail=0
echo "== SolPulse submission audit =="
echo

echo "[1] claims.txt evidence paths"
while IFS='|' read -r claim proof || [ -n "$claim" ]; do
  claim=$(printf '%s' "$claim" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  proof=$(printf '%s' "$proof" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  [ -z "$claim" ] && continue
  if [ -e "$proof" ]; then
    echo "  OK   $proof"
  else
    echo "  MISS $proof   <-- no evidence in repo for claim: $claim"
    fail=1
  fi
done < claims.txt
echo

echo "[2] unit tests (vitest)"
if npm test --silent >/tmp/sp_test.log 2>&1; then
  tail -4 /tmp/sp_test.log
  echo "  OK   tests passed"
else
  tail -12 /tmp/sp_test.log
  echo "  FAIL tests failed"
  fail=1
fi
echo

echo "[3] production build"
if npm run build --silent >/tmp/sp_build.log 2>&1; then
  echo "  OK   next build succeeded"
else
  tail -12 /tmp/sp_build.log
  echo "  FAIL next build failed"
  fail=1
fi
echo

echo "[4] demo video"
if [ -f docs/solpulse-demo.mp4 ]; then
  echo "  OK   docs/solpulse-demo.mp4 ($(wc -c < docs/solpulse-demo.mp4) bytes)"
else
  echo "  MISS docs/solpulse-demo.mp4"
  fail=1
fi
echo

if [ "$fail" -eq 0 ]; then
  echo "RESULT: SUBMIT-READY on repo evidence (claims.txt + tests + build + demo artefacts)"
else
  echo "RESULT: NOT-READY (see MISS/FAIL lines above)"
fi
exit $fail
