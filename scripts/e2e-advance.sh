#!/usr/bin/env bash
# End-to-end test of salary advances, ratio change and emergency withdrawal on testnet.
#
# Usage: ./scripts/e2e-advance.sh
# Requires ./scripts/smoke-test.sh to have run first (employment registered, one deposit made).
#
# Flow:
#   1. second salary deposit (the credit limit needs >= 2 deposits)
#   2. worker requests an advance within the on-chain credit limit
#   3. employer approves it (employer -> worker transfer)
#   4. worker raises the emergency fund ratio to 20%
#   5. next salary deposit repays the advance automatically in the same transaction
#   6. worker withdraws part of the emergency vault
# Every amount is read back from the contract and checked against the spec.
set -euo pipefail

cd "$(dirname "$0")/.."

NET=(--network testnet)
USDC_ASSET="USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
EMPLOYER_ID="smoke-employer"
WORKER_ID="smoke-worker"
SALARY=1000000000    # 100 USDC
ADVANCE=200000000    # 20 USDC
NEW_RATIO=2000       # 20%
WITHDRAW=50000000    # 5 USDC

EMPLOYER="$(stellar keys address "$EMPLOYER_ID")"
WORKER="$(stellar keys address "$WORKER_ID")"

send() { # send <identity> <fn> [args...]: signed transaction
  local source="$1"
  shift
  stellar contract invoke --id domesticpay --source "$source" "${NET[@]}" --send=yes -- "$@" 2>/dev/null
}
read_only() { # read_only <fn> [args...]: simulation, no transaction
  stellar contract invoke --id domesticpay --source "$WORKER_ID" "${NET[@]}" -- "$@" 2>/dev/null
}
field() { # field <json> <key>
  python3 -c "import json,sys; print(json.loads(sys.argv[1])[sys.argv[2]])" "$1" "$2"
}
check() { # check <label> <actual> <expected>
  if [ "$2" != "$3" ]; then
    echo "FAIL $1: expected $3, got $2" >&2
    exit 1
  fi
  echo "ok   $1 = $2"
}

echo "== Buying 300 USDC for the employer on the testnet DEX"
stellar tx new path-payment-strict-receive --source "$EMPLOYER_ID" --send-asset native \
  --send-max 30000000000 --destination "$EMPLOYER" --dest-asset "$USDC_ASSET" \
  --dest-amount 3000000000 "${NET[@]}" 2>/dev/null

echo "== 1. Second salary deposit"
send "$EMPLOYER_ID" deposit_salary --employer "$EMPLOYER" --worker "$WORKER" --amount "$SALARY" >/dev/null

LIMIT="$(read_only get_credit_limit --worker "$WORKER" --employer "$EMPLOYER" | tr -d '"')"
echo "     credit limit: $LIMIT stroops"
if [ "$LIMIT" -lt "$ADVANCE" ]; then
  echo "FAIL credit limit $LIMIT is below the requested advance $ADVANCE" >&2
  exit 1
fi

echo "== 2. Worker requests a $ADVANCE stroop advance"
ADV="$(send "$WORKER_ID" request_advance --worker "$WORKER" --employer "$EMPLOYER" --amount "$ADVANCE")"
check "advance status" "$(field "$ADV" status)" "Requested"

echo "== 3. Employer approves it"
ADV="$(send "$EMPLOYER_ID" approve_advance --employer "$EMPLOYER" --worker "$WORKER")"
check "advance status" "$(field "$ADV" status)" "Active"
check "advance outstanding" "$(field "$ADV" outstanding)" "$ADVANCE"

echo "== 4. Worker sets the emergency fund ratio to $NEW_RATIO bps"
send "$WORKER_ID" set_emergency_fund_ratio --worker "$WORKER" --ratio_bps "$NEW_RATIO" >/dev/null
check "ratio" "$(read_only get_ratio --worker "$WORKER")" "$NEW_RATIO"

VAULT_BEFORE="$(read_only get_vault_balance --worker "$WORKER" | tr -d '"')"

echo "== 5. Next salary deposit repays the advance in the same transaction"
REC="$(send "$EMPLOYER_ID" deposit_salary --employer "$EMPLOYER" --worker "$WORKER" --amount "$SALARY")"
REMAINING=$((SALARY - ADVANCE))
EMERGENCY=$((REMAINING * NEW_RATIO / 10000))
check "repaid" "$(field "$REC" repaid)" "$ADVANCE"
check "emergency" "$(field "$REC" emergency)" "$EMERGENCY"
check "net" "$(field "$REC" net)" "$((REMAINING - EMERGENCY))"
check "gross == repaid + emergency + net" \
  "$(($(field "$REC" repaid) + $(field "$REC" emergency) + $(field "$REC" net)))" "$SALARY"
ADV="$(read_only get_advance --employer "$EMPLOYER" --worker "$WORKER")"
check "advance status" "$(field "$ADV" status)" "Repaid"

echo "== 6. Worker withdraws $WITHDRAW stroops from the emergency vault"
LEFT="$(send "$WORKER_ID" withdraw_emergency --worker "$WORKER" --amount "$WITHDRAW" | tr -d '"')"
check "vault after withdrawal" "$LEFT" "$((VAULT_BEFORE + EMERGENCY - WITHDRAW))"

echo "== Credit passport"
read_only get_credit_profile --worker "$WORKER"
echo
echo "All checks passed. History: https://stellar.expert/explorer/testnet/contract/$(stellar contract alias show domesticpay "${NET[@]}" 2>/dev/null || echo domesticpay)"
