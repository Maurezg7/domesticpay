#!/usr/bin/env bash
# Build and deploy DomesticPay to Stellar testnet.
#
# Usage: ./scripts/deploy.sh [source-identity]
#   source-identity: stellar CLI identity that pays for the deploy and becomes admin (default: admin).
#
# Creates the identity (funded by Friendbot) if it does not exist, deploys the contract with
# the testnet USDC SAC as its fixed token, saves the CLI alias "domesticpay" and writes
# deployments/testnet.json.
set -euo pipefail

cd "$(dirname "$0")/.."

NETWORK="testnet"
SOURCE="${1:-admin}"
ALIAS="domesticpay"
USDC_ASSET="USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
WASM="target/wasm32v1-none/release/domesticpay.wasm"

if ! stellar keys address "$SOURCE" >/dev/null 2>&1; then
  echo "Creating identity '$SOURCE' funded by Friendbot..."
  stellar keys generate "$SOURCE" --network "$NETWORK" --fund
fi
ADMIN_ADDRESS="$(stellar keys address "$SOURCE")"

# Derive the USDC Stellar Asset Contract address instead of hardcoding it.
TOKEN_ID="$(stellar contract id asset --asset "$USDC_ASSET" --network "$NETWORK")"

echo "Building wasm..."
stellar contract build

echo "Uploading wasm..."
WASM_HASH="$(stellar contract upload --wasm "$WASM" --source "$SOURCE" --network "$NETWORK")"

echo "Deploying contract (admin=$ADMIN_ADDRESS, token=$TOKEN_ID)..."
CONTRACT_ID="$(stellar contract deploy \
  --wasm-hash "$WASM_HASH" \
  --source "$SOURCE" \
  --network "$NETWORK" \
  --alias "$ALIAS" \
  -- \
  --admin "$ADMIN_ADDRESS" \
  --token "$TOKEN_ID")"

# Sanity check: the deployed contract reports the expected token.
DEPLOYED_TOKEN="$(stellar contract invoke --id "$CONTRACT_ID" --source "$SOURCE" --network "$NETWORK" -- token | tr -d '"')"
if [ "$DEPLOYED_TOKEN" != "$TOKEN_ID" ]; then
  echo "Token mismatch: expected $TOKEN_ID, got $DEPLOYED_TOKEN" >&2
  exit 1
fi

mkdir -p deployments
cat > deployments/testnet.json <<EOF
{
  "network": "$NETWORK",
  "contract_id": "$CONTRACT_ID",
  "wasm_hash": "$WASM_HASH",
  "admin": "$ADMIN_ADDRESS",
  "token": "$TOKEN_ID",
  "token_asset": "$USDC_ASSET",
  "deployed_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
EOF

echo
echo "Contract ID: $CONTRACT_ID"
echo "Explorer:    https://stellar.expert/explorer/testnet/contract/$CONTRACT_ID"
echo "Saved to deployments/testnet.json and CLI alias '$ALIAS'."
