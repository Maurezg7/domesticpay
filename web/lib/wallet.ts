// Stellar Wallets Kit v2 integration for the employer panel.
// Freighter is exposed through the kit's Varial module in v2.
const NETWORK = "TESTNET";

type KitBundle = {
  kit: typeof import("@creit-tech/stellar-wallets-kit/sdk").StellarWalletsKit;
  moduleId: string;
  networks: typeof import("@creit-tech/stellar-wallets-kit/types").Networks;
};

let bundlePromise: Promise<KitBundle> | null = null;

async function getKit(): Promise<KitBundle> {
  if (!bundlePromise) {
    bundlePromise = (async () => {
      const [sdk, varial, types] = await Promise.all([
        import("@creit-tech/stellar-wallets-kit/sdk"),
        import("@creit-tech/stellar-wallets-kit/modules/varial"),
        import("@creit-tech/stellar-wallets-kit/types"),
      ]);
      const kit = sdk.StellarWalletsKit;
      kit.init({
        modules: [new varial.VarialModule()],
        selectedWalletId: varial.VARIAL_ID,
        network: types.Networks[NETWORK],
      });
      return {
        kit,
        moduleId: varial.VARIAL_ID,
        networks: types.Networks,
      };
    })();
  }
  return bundlePromise;
}

export async function connectWallet(): Promise<string> {
  const { kit, moduleId } = await getKit();
  kit.setWallet(moduleId);
  const { address } = await kit.fetchAddress();
  return address;
}

export async function restoreWallet(): Promise<string | null> {
  try {
    const { kit, moduleId } = await getKit();
    kit.setWallet(moduleId);
    const { address } = await kit.getAddress();
    return address || null;
  } catch {
    return null;
  }
}

export async function disconnectWallet(): Promise<void> {
  try {
    const { kit } = await getKit();
    await kit.disconnect();
  } catch {
    // Nothing to disconnect.
  }
}

export async function signTransactionWithWallet(
  xdr: string,
  opts?: { networkPassphrase?: string; address?: string },
): Promise<{ signedTxXdr: string; signerAddress?: string }> {
  const { kit } = await getKit();
  const result = await kit.signTransaction(xdr, opts);
  return {
    signedTxXdr: result.signedTxXdr,
    signerAddress: result.signerAddress,
  };
}

export async function signAuthEntryWithWallet(
  authEntry: string,
  opts?: { networkPassphrase?: string; address?: string },
): Promise<{ signedAuthEntry: string; signerAddress?: string }> {
  const { kit } = await getKit();
  const result = await kit.signAuthEntry(authEntry, opts);
  return {
    signedAuthEntry: result.signedAuthEntry,
    signerAddress: result.signerAddress,
  };
}

export function isUserRejection(error: unknown): boolean {
  const message = (
    error instanceof Error ? error.message : String(error ?? "")
  ).toLowerCase();
  return (
    message.includes("user rejected") ||
    message.includes("user cancelled") ||
    message.includes("user canceled") ||
    message.includes("closed the modal") ||
    message.includes("denied")
  );
}
