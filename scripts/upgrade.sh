#!/usr/bin/env bash
# Upgrade the deployed DomesticPay contract in place (same contract ID) with the current code.
#
# Usage: ./scripts/upgrade.sh [admin-identity]
# Only the admin can call `upgrade`. Storage is kept; only the wasm changes, so any
# new code must stay compatible with the existing storage layout.
set -euo pipefail

cd "$(dirname "$0")/.."

NETWORK="testnet"
SOURCE="${1:-admin}"
DEPLOYMENT="deployments/testnet.json"
WASM="target/wasm32v1-none/release/domesticpay.wasm"

CONTRACT_ID="$(python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['contract_id'])" "$DEPLOYMENT")"

cargo test --quiet
stellar contract build

echo "Uploading new wasm..."
WASM_HASH="$(stellar contract upload --wasm "$WASM" --source "$SOURCE" --network "$NETWORK")"

echo "Upgrading $CONTRACT_ID to $WASM_HASH..."
stellar contract invoke --id "$CONTRACT_ID" --source "$SOURCE" --network "$NETWORK" --send=yes -- \
  upgrade --new_wasm_hash "$WASM_HASH"

python3 - "$DEPLOYMENT" "$WASM_HASH" <<'EOF'
import datetime, json, sys
path, wasm_hash = sys.argv[1], sys.argv[2]
data = json.load(open(path))
data["wasm_hash"] = wasm_hash
data["upgraded_at"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
json.dump(data, open(path, "w"), indent=2)
open(path, "a").write("\n")
EOF

echo "Upgraded. deployments/testnet.json now points to wasm $WASM_HASH."
