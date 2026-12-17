#!/usr/bin/env bash
# End-to-end smoke test of the deployed DomesticPay contract on testnet.
#
# Usage: ./scripts/smoke-test.sh
# Creates two throwaway identities (employer, worker), gives both a USDC trustline,
# buys testnet USDC for the employer on the testnet DEX (the Circle faucet no longer
# lists Stellar), registers the employment, has the worker accept it and deposits one salary.
# PERIOD_LEDGERS (optional) sets the pay period; it defaults to the contract's minimum.
# EMPLOYER_ID / WORKER_ID (optional) pick other stellar CLI identities (default: smoke-employer / smoke-worker).
set -euo pipefail

cd "$(dirname "$0")/.."

NET=(--network testnet)
USDC_ASSET="USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
EMPLOYER_ID="${EMPLOYER_ID:-smoke-employer}"
WORKER_ID="${WORKER_ID:-smoke-worker}"
SALARY=1000000000 # 100 USDC (7 decimals)

for id in "$EMPLOYER_ID" "$WORKER_ID"; do
  if ! stellar keys address "$id" >/dev/null 2>&1; then
    stellar keys generate "$id" "${NET[@]}" --fund
  fi
  # Classic G accounts need a trustline to hold USDC. Re-running it is harmless.
  stellar tx new change-trust --source "$id" --line "$USDC_ASSET" "${NET[@]}"
done

EMPLOYER="$(stellar keys address "$EMPLOYER_ID")"
WORKER="$(stellar keys address "$WORKER_ID")"

TOKEN="$(stellar contract invoke --id domesticpay --source "$EMPLOYER_ID" "${NET[@]}" -- token | tr -d '"')"
BALANCE="$(stellar contract invoke --id "$TOKEN" --source "$EMPLOYER_ID" "${NET[@]}" -- balance --id "$EMPLOYER" | tr -d '"')"
if [ "$BALANCE" -lt "$SALARY" ]; then
echo "Buying $SALARY stroops of USDC for the employer on the testnet DEX..."
stellar tx new path-payment-strict-receive \
  --source "$EMPLOYER_ID" \
  --send-asset native \
  --send-max 10000000000 \
  --destination "$EMPLOYER" \
  --dest-asset "$USDC_ASSET" \
  --dest-amount "$SALARY" \
  "${NET[@]}"
fi

invoke() {
  local source="$1"
  shift
  stellar contract invoke --id domesticpay --source "$source" "${NET[@]}" --send=yes -- "$@"
}

# get_employment returns Option<Employment>: "null" when the pair is not registered yet.
EXISTING="$(stellar contract invoke --id domesticpay --source "$EMPLOYER_ID" "${NET[@]}" -- \
  get_employment --employer "$EMPLOYER" --worker "$WORKER")"
if [ "$EXISTING" = "null" ]; then
  PERIOD="${PERIOD_LEDGERS:-$(stellar contract invoke --id domesticpay --source "$EMPLOYER_ID" "${NET[@]}" -- get_config |
    python3 -c "import json,sys; print(json.load(sys.stdin)['min_period_ledgers'])")}"
  echo "Registering employment (period: $PERIOD ledgers)..."
  invoke "$EMPLOYER_ID" register_employment \
    --employer "$EMPLOYER" --worker "$WORKER" --salary "$SALARY" --period_ledgers "$PERIOD"
fi

PENDING="$(stellar contract invoke --id domesticpay --source "$WORKER_ID" "${NET[@]}" -- \
  get_pending_employers --worker "$WORKER")"
if [[ "$PENDING" == *"$EMPLOYER"* ]]; then
  echo "Worker accepts the employment..."
  invoke "$WORKER_ID" accept_employment --worker "$WORKER" --employer "$EMPLOYER"
fi

echo "Depositing salary..."
invoke "$EMPLOYER_ID" deposit_salary --employer "$EMPLOYER" --worker "$WORKER" --amount "$SALARY"

echo "Worker emergency vault:"
stellar contract invoke --id domesticpay --source "$WORKER_ID" "${NET[@]}" -- get_vault_balance --worker "$WORKER"
echo "Worker credit profile:"
stellar contract invoke --id domesticpay --source "$WORKER_ID" "${NET[@]}" -- get_credit_profile --worker "$WORKER"
