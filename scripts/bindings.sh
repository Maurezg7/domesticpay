#!/usr/bin/env bash
# Regenerate the TypeScript bindings for the deployed DomesticPay contract.
#
# Usage: ./scripts/bindings.sh
# Reads the contract ID from deployments/testnet.json (run ./scripts/deploy.sh first).
# Output: web/packages/domesticpay (generated code, do not edit by hand).
set -euo pipefail

cd "$(dirname "$0")/.."

NETWORK="testnet"
DEPLOYMENT="deployments/testnet.json"
OUT_DIR="web/packages/domesticpay"

if [ ! -f "$DEPLOYMENT" ]; then
  echo "Missing $DEPLOYMENT: run ./scripts/deploy.sh first." >&2
  exit 1
fi

CONTRACT_ID="$(python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['contract_id'])" "$DEPLOYMENT")"

stellar contract bindings typescript \
  --network "$NETWORK" \
  --contract-id "$CONTRACT_ID" \
  --output-dir "$OUT_DIR" \
  --overwrite

echo "Bindings for $CONTRACT_ID written to $OUT_DIR"
