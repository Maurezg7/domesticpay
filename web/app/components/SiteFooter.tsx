import Image from "next/image";
import { CONTRACT_ID, EXPLORER_CONTRACT_URL, NETWORK } from "@/lib/contract";

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-tinta text-hueso/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <Image
              src="/brand/mark-light.svg"
              alt=""
              aria-hidden="true"
              width={34}
              height={24}
              unoptimized
            />
            <p className="text-lg font-bold text-hueso">DomesticPay</p>
          </div>
          <p className="mt-1 max-w-sm text-sm text-hueso/60">
            Del trabajo informal al historial crediticio verificable.
          </p>
        </div>
        <div className="max-w-xl text-sm">
          <p className="font-semibold text-hueso/90">
            Contrato público en Stellar{" "}
            {NETWORK === "testnet" ? "Testnet" : NETWORK}
          </p>
          <code className="mt-1 block break-all font-mono text-xs text-coral">
            {CONTRACT_ID}
          </code>
          <a
            href={EXPLORER_CONTRACT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 font-medium text-coral underline-offset-4 hover:underline"
          >
            Ver contrato en stellar.expert
            <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
