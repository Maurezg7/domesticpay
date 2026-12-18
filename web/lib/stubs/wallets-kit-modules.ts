// smart-account-kit re-exports an optional Stellar Wallets Kit adapter. That adapter imports
// the wallets kit's module registry, which imports every wallet it supports (MetaMask's needs
// an npm package this app does not install). DomesticPay never uses the adapter: the employer
// signs through lib/wallet.ts, which loads only the Freighter module. next.config.ts points
// the registry at this empty stand-in so it stays out of the bundle.
export function defaultModules(): never[] {
  return [];
}

export function sep43Modules(): never[] {
  return [];
}
