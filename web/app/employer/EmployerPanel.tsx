"use client";

import Image from "next/image";
import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StrKey } from "domesticpay";
import type { Advance, Employment, PaymentRecord } from "domesticpay";
import { NETWORK } from "@/lib/contract";
import {
  LEDGERS_PER_DAY,
  actionErrorMessage,
  approveAdvance,
  fetchAdvance,
  fetchEmployment,
  fetchWorkerHistory,
  getUsdcBalance,
  paySalary,
  registerEmployment,
  rejectAdvance,
  shortAddress,
  simulateDepositSalary,
  txExplorerUrl,
  type TxStep,
} from "@/lib/employer";
import {
  formatPeriod,
  formatUsdc,
  stroopsToUsdc,
  usdcToStroops,
} from "@/lib/format";
import { connectWallet, disconnectWallet, restoreWallet } from "@/lib/wallet";
import { SplitPreview } from "./SplitPreview";

type ActionKind = "add" | "pay" | "approve" | "reject";

type WorkerInfo = {
  employment: Employment | null;
  advance: Advance | null;
  history: PaymentRecord[];
  loading: boolean;
  error: string | null;
};

type Receipt = {
  kind: ActionKind;
  title: string;
  hash: string;
  payment?: PaymentRecord;
};

type ActionError = {
  kind: ActionKind;
  message: string;
};

const STEP_LABEL: Record<TxStep, string> = {
  preparing: "Preparando la operación…",
  signing: "Firma en tu billetera…",
  sending: "Enviando a la red…",
};

// Pay periods in ledgers (~5 s each). On testnet the contract's minimum period
// is 120 ledgers (~10 min) so a demo can go through several periods quickly.
const PERIOD_OPTIONS = [
  ...(NETWORK === "testnet"
    ? [{ ledgers: 120, label: "Cada 10 minutos (prueba en testnet)" }]
    : []),
  { ledgers: 7 * LEDGERS_PER_DAY, label: "Cada semana (7 días)" },
  { ledgers: 15 * LEDGERS_PER_DAY, label: "Cada quincena (15 días)" },
  { ledgers: 30 * LEDGERS_PER_DAY, label: "Cada mes (30 días)" },
];

const PRIMARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-coral px-5 py-2.5 text-sm font-semibold text-tinta transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-tinta/20 bg-white px-4 py-2.5 text-sm font-semibold text-tinta transition hover:border-coral hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-not-allowed disabled:opacity-50";
const DARK_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-tinta px-5 py-2.5 text-sm font-semibold text-hueso transition hover:bg-tinta/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-not-allowed disabled:opacity-50";
const INPUT_CLASS =
  "mt-2 w-full rounded-2xl border border-tinta/15 bg-white px-4 py-3 text-base text-tinta placeholder:text-tinta/35 focus:border-coral focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:opacity-60";
const CARD_CLASS =
  "rounded-3xl border border-tinta/10 bg-white p-6 shadow-[0_1px_2px_rgba(15,27,45,0.04),0_12px_32px_rgba(15,27,45,0.06)]";
const SUCCESS_BOX =
  "rounded-2xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-tinta";
const WARNING_BOX =
  "rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-tinta";
const ERROR_BOX =
  "rounded-2xl border border-coral/40 bg-coral/10 px-4 py-3 text-sm text-tinta";

const ADDRESS_PATTERN = /\b[GC][A-Z2-7]{55}\b/;

function isValidWorkerAddress(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value);
}

function parseWorkerInput(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (isValidWorkerAddress(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    for (const key of ["worker", "address", "code", "c"]) {
      const value = url.searchParams.get(key)?.trim();
      if (value && isValidWorkerAddress(value)) return value;
    }
  } catch {
    // Not a URL; fall through to address extraction.
  }
  const match = trimmed.match(ADDRESS_PATTERN);
  return match && isValidWorkerAddress(match[0]) ? match[0] : null;
}

function storageKey(employer: string): string {
  return `domesticpay:workers:${employer}`;
}

function readStoredWorkers(employer: string): string[] {
  try {
    const raw = localStorage.getItem(storageKey(employer));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = new Set<string>();
    for (const item of parsed) {
      if (typeof item === "string" && isValidWorkerAddress(item)) {
        unique.add(item);
      }
    }
    return Array.from(unique);
  } catch {
    return [];
  }
}

function persistWorkers(employer: string, workers: string[]): void {
  try {
    localStorage.setItem(storageKey(employer), JSON.stringify(workers));
  } catch {
    // Storage can be unavailable in private mode; the on-chain state still works.
  }
}

async function loadWorkerInfo(
  employer: string,
  worker: string,
): Promise<WorkerInfo> {
  const [employment, advance] = await Promise.all([
    fetchEmployment(employer, worker),
    fetchAdvance(employer, worker),
  ]);
  let history: PaymentRecord[] = [];
  let error: string | null = null;
  try {
    history = await fetchWorkerHistory(worker);
  } catch (historyError) {
    error = actionErrorMessage(historyError);
  }
  return { employment, advance, history, loading: false, error };
}

async function fetchWorkersMap(
  employer: string,
  addresses: string[],
): Promise<Record<string, WorkerInfo>> {
  const entries = await Promise.all(
    addresses.map(
      async (worker) =>
        [worker, await loadWorkerInfo(employer, worker)] as const,
    ),
  );
  return Object.fromEntries(entries);
}

function pickDefaultWorker(
  addresses: string[],
  map: Record<string, WorkerInfo>,
): string | null {
  const active = addresses.find((worker) => map[worker]?.employment?.active);
  return active ?? addresses[0] ?? null;
}

function formatTimestamp(timestamp: bigint | number): string {
  const millis = Number(timestamp) * 1000;
  if (!Number.isFinite(millis) || millis <= 0) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-419", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(millis));
}

function Spinner() {
  return (
    <span
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
      aria-hidden="true"
    />
  );
}

function TxLink({ hash }: { hash: string }) {
  if (!hash) return null;
  return (
    <a
      href={txExplorerUrl(hash)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center text-sm font-semibold text-tinta underline decoration-tinta/30 underline-offset-4 transition hover:text-coral"
    >
      Ver la transacción en stellar.expert ↗
    </a>
  );
}

function SplitSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      <div className="h-12 animate-pulse rounded-2xl bg-tinta/10 motion-reduce:animate-none" />
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="h-14 animate-pulse rounded-2xl bg-tinta/10 motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-tinta/10 bg-hueso px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-tinta/50">
        {label}
      </p>
      <p className="mt-1 text-base font-bold tabular-nums text-tinta">
        {value}
      </p>
    </div>
  );
}

export function EmployerPanel() {
  const [address, setAddress] = useState<string | null>(null);
  const [walletConnecting, setWalletConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [balance, setBalance] = useState<bigint | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [balanceError, setBalanceError] = useState<string | null>(null);

  const [workerAddresses, setWorkerAddresses] = useState<string[]>([]);
  const [workers, setWorkers] = useState<Record<string, WorkerInfo>>({});
  const [workersLoading, setWorkersLoading] = useState(false);
  const [workersError, setWorkersError] = useState<string | null>(null);
  const [selectedWorker, setSelectedWorker] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [addWorkerInput, setAddWorkerInput] = useState("");
  const [addSalaryInput, setAddSalaryInput] = useState("");
  const [addPeriodLedgers, setAddPeriodLedgers] = useState(
    30 * LEDGERS_PER_DAY,
  );
  const [addFormError, setAddFormError] = useState<string | null>(null);

  const [salaryInput, setSalaryInput] = useState("");
  const [preview, setPreview] = useState<PaymentRecord | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewNonce, setPreviewNonce] = useState(0);

  const [actionKind, setActionKind] = useState<ActionKind | null>(null);
  const [actionStep, setActionStep] = useState<TxStep | null>(null);
  const [actionError, setActionError] = useState<ActionError | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const busy = actionKind !== null;

  const refreshBalance = useCallback((employer: string) => {
    setBalanceLoading(true);
    setBalanceError(null);
    getUsdcBalance(employer)
      .then((value) => setBalance(value))
      .catch((error) => {
        setBalance(null);
        setBalanceError(actionErrorMessage(error));
      })
      .finally(() => setBalanceLoading(false));
  }, []);

  const startSession = useCallback(
    async (employer: string) => {
      setAddress(employer);
      setWalletError(null);
      setSelectedWorker(null);
      setPreview(null);
      setPreviewError(null);
      setActionError(null);
      setReceipt(null);
      setShowAddForm(false);
      setBalance(null);
      refreshBalance(employer);

      const stored = readStoredWorkers(employer);
      setWorkerAddresses(stored);
      setWorkersLoading(stored.length > 0);
      setWorkersError(null);

      if (stored.length === 0) {
        setWorkers({});
        setWorkersLoading(false);
        return;
      }

      try {
        const map = await fetchWorkersMap(employer, stored);
        setWorkers(map);
        const first = pickDefaultWorker(stored, map);
        if (first) {
          setSelectedWorker(first);
          const employment = map[first]?.employment;
          setSalaryInput(employment ? stroopsToUsdc(employment.salary) : "");
        }
      } catch (error) {
        setWorkersError(actionErrorMessage(error));
      } finally {
        setWorkersLoading(false);
      }
    },
    [refreshBalance],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const restored = await restoreWallet();
      if (restored && !cancelled) {
        await startSession(restored);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [startSession]);

  const selectedInfo = selectedWorker ? workers[selectedWorker] : undefined;
  const employment = selectedInfo?.employment ?? null;
  const pendingAdvance =
    selectedInfo?.advance && selectedInfo.advance.status.tag === "Requested"
      ? selectedInfo.advance
      : null;
  const activeAdvance =
    selectedInfo?.advance && selectedInfo.advance.status.tag === "Active"
      ? selectedInfo.advance
      : null;

  const workerHistory = useMemo(
    () =>
      (selectedInfo?.history ?? []).filter(
        (record) => record.employer === address,
      ),
    [selectedInfo?.history, address],
  );

  let amountStroops: bigint | null = null;
  let salaryError: string | null = null;
  if (!salaryInput.trim()) {
    salaryError = "Ingresa el monto del sueldo.";
  } else {
    try {
      amountStroops = usdcToStroops(salaryInput);
      if (amountStroops <= 0n) {
        salaryError = "El monto tiene que ser mayor a cero.";
        amountStroops = null;
      }
    } catch {
      salaryError = "Ingresa un monto válido (hasta 7 decimales).";
    }
  }

  useEffect(() => {
    if (!address || !selectedWorker) return;
    if (salaryError || !amountStroops) return;
    let cancelled = false;
    const employer = address;
    const worker = selectedWorker;
    const amount = amountStroops;
    const timer = setTimeout(() => {
      (async () => {
        try {
          const record = await simulateDepositSalary(employer, worker, amount);
          if (!cancelled) {
            setPreview(record);
            setPreviewError(null);
          }
        } catch (error) {
          if (!cancelled) {
            setPreview(null);
            setPreviewError(actionErrorMessage(error));
          }
        }
      })();
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [address, selectedWorker, amountStroops, salaryError, previewNonce]);

  async function handleConnect() {
    setWalletConnecting(true);
    setWalletError(null);
    try {
      const connected = await connectWallet();
      await startSession(connected);
    } catch (error) {
      setWalletError(actionErrorMessage(error));
    } finally {
      setWalletConnecting(false);
    }
  }

  async function handleDisconnect() {
    await disconnectWallet();
    setAddress(null);
    setBalance(null);
    setBalanceError(null);
    setWorkerAddresses([]);
    setWorkers({});
    setSelectedWorker(null);
    setWorkersError(null);
    setShowAddForm(false);
    resetPaymentState();
  }

  function resetPaymentState() {
    setPreview(null);
    setPreviewError(null);
    setSalaryInput("");
    setActionError(null);
    setReceipt(null);
    setAddFormError(null);
    setActionKind(null);
    setActionStep(null);
  }

  function handleSelectWorker(worker: string) {
    setSelectedWorker(worker);
    setShowAddForm(false);
    setAddFormError(null);
    setActionError(null);
    setReceipt(null);
    const employment = workers[worker]?.employment;
    setSalaryInput(employment ? stroopsToUsdc(employment.salary) : "");
    setPreview(null);
    setPreviewError(null);
    setPreviewNonce((value) => value + 1);
  }

  function handleOpenAdd() {
    setShowAddForm(true);
    setAddFormError(null);
    setActionError(null);
    setReceipt(null);
  }

  function handleCloseAdd() {
    setShowAddForm(false);
    setAddFormError(null);
  }

  function handleSalaryChange(value: string) {
    setSalaryInput(value);
    setPreview(null);
    setPreviewError(null);
  }

  function handleRetryPreview() {
    setPreview(null);
    setPreviewError(null);
    setPreviewNonce((value) => value + 1);
  }

  async function refreshAfterAction(employer: string, worker: string) {
    const stored = readStoredWorkers(employer);
    const map = await fetchWorkersMap(employer, stored);
    setWorkers(map);
    refreshBalance(employer);
    setPreview(null);
    setPreviewError(null);
    setPreviewNonce((value) => value + 1);
    return map[worker];
  }

  async function reloadSelectedWorker() {
    if (!address || !selectedWorker) return;
    const info = await loadWorkerInfo(address, selectedWorker);
    setWorkers((previous) => ({ ...previous, [selectedWorker]: info }));
  }

  async function handleAddWorker(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!address || busy) return;
    setAddFormError(null);
    setActionError(null);
    setReceipt(null);

    const worker = parseWorkerInput(addWorkerInput);
    if (!worker) {
      setAddFormError(
        "Ingresa un código para cobrar válido (empieza con G o C) o pega el link de invitación.",
      );
      return;
    }
    let salary: bigint;
    try {
      salary = usdcToStroops(addSalaryInput);
    } catch {
      setAddFormError("Ingresa un sueldo válido en USDC.");
      return;
    }
    if (salary <= 0n) {
      setAddFormError("El sueldo tiene que ser mayor a cero.");
      return;
    }
    if (worker === address) {
      setAddFormError(
        "La trabajadora no puede ser la misma persona que el empleador.",
      );
      return;
    }

    setActionKind("add");
    setActionStep("preparing");
    try {
      const { hash } = await registerEmployment(
        address,
        worker,
        salary,
        addPeriodLedgers,
        setActionStep,
      );
      const nextAddresses = Array.from(
        new Set([...readStoredWorkers(address), worker]),
      );
      persistWorkers(address, nextAddresses);
      setWorkerAddresses(nextAddresses);
      setSelectedWorker(worker);
      setSalaryInput(stroopsToUsdc(salary));
      setPreview(null);
      setPreviewError(null);
      setPreviewNonce((value) => value + 1);
      setShowAddForm(false);
      setAddWorkerInput("");
      setAddSalaryInput("");
      setReceipt({
        kind: "add",
        title: `Enviamos la oferta a ${shortAddress(worker)}. Falta que la acepte desde su app.`,
        hash,
      });
      const map = await fetchWorkersMap(address, nextAddresses);
      setWorkers(map);
      refreshBalance(address);
    } catch (error) {
      setAddFormError(actionErrorMessage(error));
    } finally {
      setActionKind(null);
      setActionStep(null);
    }
  }

  async function handlePay() {
    if (!address || !selectedWorker || !amountStroops || !preview || busy) {
      return;
    }
    const worker = selectedWorker;
    const amount = amountStroops;
    setActionKind("pay");
    setActionStep("preparing");
    setActionError(null);
    setReceipt(null);
    try {
      const { record, hash } = await paySalary(
        address,
        worker,
        amount,
        setActionStep,
      );
      setReceipt({
        kind: "pay",
        title: "Pago confirmado",
        hash,
        payment: record,
      });
      await refreshAfterAction(address, worker);
    } catch (error) {
      setActionError({ kind: "pay", message: actionErrorMessage(error) });
    } finally {
      setActionKind(null);
      setActionStep(null);
    }
  }

  async function handleApproveAdvance() {
    if (!address || !selectedWorker || busy) return;
    const worker = selectedWorker;
    setActionKind("approve");
    setActionStep("preparing");
    setActionError(null);
    setReceipt(null);
    try {
      const { advance, hash } = await approveAdvance(
        address,
        worker,
        setActionStep,
      );
      setReceipt({
        kind: "approve",
        title: `Aprobaste un adelanto de ${formatUsdc(advance.amount)}`,
        hash,
      });
      await refreshAfterAction(address, worker);
    } catch (error) {
      setActionError({ kind: "approve", message: actionErrorMessage(error) });
    } finally {
      setActionKind(null);
      setActionStep(null);
    }
  }

  async function handleRejectAdvance() {
    if (!address || !selectedWorker || busy) return;
    const worker = selectedWorker;
    setActionKind("reject");
    setActionStep("preparing");
    setActionError(null);
    setReceipt(null);
    try {
      const { hash } = await rejectAdvance(address, worker, setActionStep);
      setReceipt({
        kind: "reject",
        title: "Rechazaste la solicitud de adelanto",
        hash,
      });
      await refreshAfterAction(address, worker);
    } catch (error) {
      setActionError({ kind: "reject", message: actionErrorMessage(error) });
    } finally {
      setActionKind(null);
      setActionStep(null);
    }
  }

  function handleRemoveLocal(worker: string) {
    if (!address) return;
    const nextAddresses = readStoredWorkers(address).filter(
      (item) => item !== worker,
    );
    persistWorkers(address, nextAddresses);
    setWorkerAddresses(nextAddresses);
    setWorkers((previous) => {
      const next = { ...previous };
      delete next[worker];
      return next;
    });
    if (selectedWorker === worker) {
      const nextSelected = nextAddresses[0] ?? null;
      setSelectedWorker(nextSelected);
      const nextEmployment = nextSelected
        ? workers[nextSelected]?.employment
        : null;
      setSalaryInput(
        nextEmployment ? stroopsToUsdc(nextEmployment.salary) : "",
      );
      setPreview(null);
      setPreviewError(null);
      setPreviewNonce((value) => value + 1);
    }
  }

  function payButtonLabel(): string {
    if (actionKind === "pay" && actionStep) return STEP_LABEL[actionStep];
    return "Pagar sueldo";
  }

  const canPay =
    !busy &&
    Boolean(
      address && selectedWorker && employment?.active && employment.accepted,
    ) &&
    Boolean(preview) &&
    !salaryError &&
    amountStroops !== null;

  return (
    <main className="dp-shell flex-1 py-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-tinta sm:text-4xl">
          Tu panel de pagos
        </h1>
        <p className="max-w-2xl leading-relaxed text-tinta/70">
          Conecta tu billetera, paga el sueldo en una sola operación y revisa
          los adelantos y el historial de tus trabajadoras.
        </p>
      </div>

      {!address ? (
        <div className="mt-10 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:gap-10">
          <section className={CARD_CLASS}>
            <Image
              src="/brand/mark.svg"
              alt=""
              aria-hidden="true"
              width={48}
              height={35}
              unoptimized
            />
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-tinta">
              Conecta tu billetera
            </h2>
            <p className="mt-2 leading-relaxed text-tinta/70">
              Usa Freighter en la red de prueba (testnet) para registrar a tus
              trabajadoras, pagar sueldos y aprobar adelantos.
            </p>
            {walletError && (
              <p role="alert" className={`mt-4 ${ERROR_BOX}`}>
                {walletError}
              </p>
            )}
            <button
              type="button"
              onClick={handleConnect}
              disabled={walletConnecting}
              className={`mt-6 ${PRIMARY_BUTTON}`}
            >
              {walletConnecting && <Spinner />}
              {walletConnecting ? "Conectando…" : "Conectar billetera"}
            </button>
          </section>

          <section
            aria-labelledby="pasos-titulo"
            className="rounded-3xl border border-mist p-6 sm:p-8"
          >
            <h2
              id="pasos-titulo"
              className="text-xl font-extrabold tracking-tight text-tinta"
            >
              Cómo funciona
            </h2>
            <ol className="mt-6 grid gap-6 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {[
                {
                  title: "Registras la relación",
                  text: "Pega el código para cobrar de tu trabajadora, su sueldo y cada cuánto le pagas.",
                },
                {
                  title: "Ella la acepta",
                  text: "Desde su app confirma la oferta. Sin su permiso nadie puede pagarle ni tocar su historial.",
                },
                {
                  title: "Pagas en un solo paso",
                  text: "Ves el desglose antes de firmar: adelanto, fondo de emergencia y neto, en la misma operación.",
                },
              ].map((step, index) => (
                <li
                  key={step.title}
                  className="flex gap-4 sm:flex-col sm:gap-3 lg:flex-row xl:flex-col"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-bone"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-bold text-tinta">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-tinta/70">
                      {step.text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : (
        <>
          <section className={`mt-8 ${CARD_CLASS}`}>
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-tinta/10 bg-hueso">
                  <Image
                    src="/brand/mark.svg"
                    alt=""
                    aria-hidden="true"
                    width={32}
                    height={23}
                    unoptimized
                  />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-tinta/50">
                    Billetera conectada
                  </p>
                  <p
                    className="mt-1 font-mono text-sm font-semibold text-tinta"
                    title={address}
                  >
                    {shortAddress(address)}
                  </p>
                  <span className="mt-1 inline-flex items-center rounded-full bg-tinta/5 px-2.5 py-0.5 text-xs font-semibold text-tinta/70">
                    Testnet
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-tinta/50">
                    Saldo disponible
                  </p>
                  {balanceLoading ? (
                    <div className="mt-2 h-8 w-36 animate-pulse rounded-xl bg-tinta/10 motion-reduce:animate-none" />
                  ) : balanceError ? (
                    <p role="alert" className="mt-1 text-sm text-tinta/70">
                      No pudimos leer tu saldo.{" "}
                      <button
                        type="button"
                        onClick={() => refreshBalance(address)}
                        className="font-semibold text-tinta underline underline-offset-2 hover:text-coral"
                      >
                        Reintentar
                      </button>
                    </p>
                  ) : balance !== null ? (
                    <p className="mt-1 text-3xl font-extrabold tabular-nums text-tinta">
                      {stroopsToUsdc(balance)}{" "}
                      <span className="text-sm font-semibold text-tinta/50">
                        USDC
                      </span>
                    </p>
                  ) : null}
                  {balance === 0n && !balanceLoading && !balanceError && (
                    <p className="mt-1 text-xs text-tinta/60">
                      Necesitas USDC de testnet para pagar sueldos.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={busy}
                  className={SECONDARY_BUTTON}
                >
                  Desconectar
                </button>
              </div>
            </div>
          </section>

          <div className="mt-8 grid gap-6 md:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] xl:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] xl:gap-10">
            <aside className={`self-start ${CARD_CLASS}`}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold tracking-tight text-tinta">
                  Mis trabajadoras
                </h2>
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center rounded-xl border border-tinta/15 px-3 text-sm font-semibold text-tinta transition hover:border-coral hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-not-allowed disabled:opacity-50"
                >
                  + Agregar
                </button>
              </div>
              <p className="mt-1 text-sm text-tinta/60">
                Guardadas en este dispositivo y verificadas en la cadena.
              </p>

              {workersError && (
                <p role="alert" className={`mt-4 ${ERROR_BOX}`}>
                  {workersError}
                </p>
              )}

              <div className="mt-4 space-y-2">
                {workersLoading && workerAddresses.length === 0 ? (
                  [0, 1].map((item) => (
                    <div
                      key={item}
                      className="h-16 animate-pulse rounded-2xl bg-tinta/10 motion-reduce:animate-none"
                    />
                  ))
                ) : workerAddresses.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-tinta/20 px-4 py-5 text-sm leading-relaxed text-tinta/60">
                    Todavía no agregaste trabajadoras. Registra a la primera
                    para empezar a pagar su sueldo.
                  </p>
                ) : (
                  workerAddresses.map((worker) => {
                    const info = workers[worker];
                    const infoEmployment = info?.employment;
                    const isSelected =
                      selectedWorker === worker && !showAddForm;
                    const hasPending =
                      info?.advance?.status.tag === "Requested";
                    return (
                      <button
                        key={worker}
                        type="button"
                        onClick={() => handleSelectWorker(worker)}
                        disabled={busy}
                        aria-pressed={isSelected}
                        className={`w-full rounded-2xl border px-4 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-not-allowed disabled:opacity-60 ${
                          isSelected
                            ? "border-coral bg-coral/5"
                            : "border-tinta/10 bg-white hover:border-coral/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-semibold text-tinta">
                            {shortAddress(worker)}
                          </span>
                          {!info ? (
                            <span className="h-4 w-14 animate-pulse rounded-full bg-tinta/10 motion-reduce:animate-none" />
                          ) : infoEmployment?.active &&
                            !infoEmployment.accepted ? (
                            <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs font-semibold text-[#7a4f08]">
                              Por aceptar
                            </span>
                          ) : infoEmployment?.active ? (
                            <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success-ink">
                              Activa
                            </span>
                          ) : infoEmployment ? (
                            <span className="rounded-full bg-tinta/10 px-2 py-0.5 text-xs font-semibold text-tinta/60">
                              Inactiva
                            </span>
                          ) : (
                            <span className="rounded-full bg-tinta/10 px-2 py-0.5 text-xs font-semibold text-tinta/60">
                              Sin registro
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tinta/60">
                          {infoEmployment && (
                            <span>
                              Sueldo {formatUsdc(infoEmployment.salary)}
                            </span>
                          )}
                          {hasPending && (
                            <span className="rounded-full bg-coral/15 px-2 py-0.5 font-semibold text-coral">
                              Adelanto pendiente
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            <section className="min-w-0 space-y-6">
              {showAddForm ? (
                <div className={CARD_CLASS}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-extrabold tracking-tight text-tinta">
                        Agregar trabajadora
                      </h2>
                      <p className="mt-1 max-w-xl text-sm leading-relaxed text-tinta/60">
                        Pega su código para cobrar o el link de invitación. El
                        registro queda guardado en la cadena.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseAdd}
                      disabled={busy}
                      className={SECONDARY_BUTTON}
                    >
                      Cancelar
                    </button>
                  </div>

                  <form
                    onSubmit={handleAddWorker}
                    className="mt-6 space-y-5"
                    noValidate
                  >
                    <div>
                      <label
                        htmlFor="worker-address"
                        className="text-sm font-semibold text-tinta"
                      >
                        Código para cobrar o link de invitación
                      </label>
                      <input
                        id="worker-address"
                        type="text"
                        value={addWorkerInput}
                        onChange={(event) =>
                          setAddWorkerInput(event.target.value)
                        }
                        placeholder="G... o https://…/worker?code=G..."
                        autoComplete="off"
                        spellCheck={false}
                        disabled={busy}
                        className={`${INPUT_CLASS} font-mono text-sm`}
                      />
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="worker-salary"
                          className="text-sm font-semibold text-tinta"
                        >
                          Sueldo por período (USDC)
                        </label>
                        <input
                          id="worker-salary"
                          type="text"
                          inputMode="decimal"
                          value={addSalaryInput}
                          onChange={(event) =>
                            setAddSalaryInput(event.target.value)
                          }
                          placeholder="300.00"
                          disabled={busy}
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="worker-period"
                          className="text-sm font-semibold text-tinta"
                        >
                          Período de pago
                        </label>
                        <select
                          id="worker-period"
                          value={addPeriodLedgers}
                          onChange={(event) =>
                            setAddPeriodLedgers(Number(event.target.value))
                          }
                          disabled={busy}
                          className={INPUT_CLASS}
                        >
                          {PERIOD_OPTIONS.map((option) => (
                            <option key={option.ledgers} value={option.ledgers}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {addFormError && (
                      <p role="alert" className={ERROR_BOX}>
                        {addFormError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={busy}
                        className={PRIMARY_BUTTON}
                      >
                        {actionKind === "add" && actionStep && <Spinner />}
                        {actionKind === "add" && actionStep
                          ? STEP_LABEL[actionStep]
                          : "Registrar trabajadora"}
                      </button>
                      <p className="text-xs text-tinta/50">
                        Vas a firmar con tu billetera. No se cobra nada todavía:
                        ella tiene que aceptar la oferta desde su app.
                      </p>
                    </div>
                  </form>
                </div>
              ) : !selectedWorker ? (
                workersLoading ? (
                  <div className={`${CARD_CLASS} space-y-4`}>
                    <div className="h-6 w-48 animate-pulse rounded-lg bg-tinta/10 motion-reduce:animate-none" />
                    <div className="h-20 animate-pulse rounded-2xl bg-tinta/10 motion-reduce:animate-none" />
                  </div>
                ) : (
                  <div className={`${CARD_CLASS} text-center sm:p-10`}>
                    <Image
                      src="/brand/mark.svg"
                      alt=""
                      aria-hidden="true"
                      width={44}
                      height={32}
                      unoptimized
                      className="mx-auto"
                    />
                    <h2 className="mt-4 text-xl font-extrabold tracking-tight text-tinta">
                      Empieza con tu primera trabajadora
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-tinta/60">
                      Agrega su código para cobrar y su sueldo. Después vas a
                      poder pagarle en un solo paso.
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      disabled={busy}
                      className={`mt-6 ${PRIMARY_BUTTON}`}
                    >
                      Agregar trabajadora
                    </button>
                  </div>
                )
              ) : (
                <>
                  {actionStep &&
                    (actionKind === "approve" || actionKind === "reject") && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="flex items-center gap-3 rounded-2xl border border-tinta/10 bg-white px-4 py-3 text-sm font-medium text-tinta shadow-sm"
                      >
                        <Spinner />
                        {STEP_LABEL[actionStep]}
                      </div>
                    )}
                  {actionError &&
                    (actionError.kind === "approve" ||
                      actionError.kind === "reject") && (
                      <p role="alert" className={ERROR_BOX}>
                        {actionError.message}
                      </p>
                    )}
                  {receipt && receipt.kind !== "pay" && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={SUCCESS_BOX}
                    >
                      <p className="font-semibold">✓ {receipt.title}</p>
                      <TxLink hash={receipt.hash} />
                    </div>
                  )}

                  <div className={CARD_CLASS}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-tinta/50">
                          Trabajadora
                        </p>
                        <h2
                          className="mt-1 font-mono text-lg font-bold tracking-tight text-tinta"
                          title={selectedWorker}
                        >
                          {shortAddress(selectedWorker)}
                        </h2>
                        <p className="mt-1 break-all font-mono text-xs text-tinta/50">
                          {selectedWorker}
                        </p>
                      </div>
                      {!selectedInfo ? (
                        <span className="h-5 w-16 animate-pulse rounded-full bg-tinta/10 motion-reduce:animate-none" />
                      ) : employment?.active && !employment.accepted ? (
                        <span className="rounded-full bg-warning/10 px-2.5 py-1 text-xs font-semibold text-[#7a4f08]">
                          Esperando que acepte
                        </span>
                      ) : employment?.active ? (
                        <span className="rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success-ink">
                          Relación activa
                        </span>
                      ) : employment ? (
                        <span className="rounded-full bg-tinta/10 px-2.5 py-1 text-xs font-semibold text-tinta/60">
                          Relación inactiva
                        </span>
                      ) : (
                        <span className="rounded-full bg-tinta/10 px-2.5 py-1 text-xs font-semibold text-tinta/60">
                          Sin registro
                        </span>
                      )}
                    </div>

                    {!selectedInfo ? (
                      <div className="mt-6 grid gap-4 sm:grid-cols-3">
                        {[0, 1, 2].map((item) => (
                          <div
                            key={item}
                            className="h-16 animate-pulse rounded-2xl bg-tinta/10 motion-reduce:animate-none"
                          />
                        ))}
                      </div>
                    ) : employment ? (
                      <div className="mt-6 grid gap-4 sm:grid-cols-3">
                        <Metric
                          label="Sueldo pactado"
                          value={formatUsdc(employment.salary)}
                        />
                        <Metric
                          label="Período de pago"
                          value={formatPeriod(employment.period_ledgers)}
                        />
                        <Metric
                          label="Pagos realizados"
                          value={String(employment.deposits)}
                        />
                      </div>
                    ) : (
                      <div className={`mt-5 ${WARNING_BOX}`}>
                        <p>
                          No encontramos una relación laboral registrada con
                          esta persona en la cadena.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleRemoveLocal(selectedWorker)}
                          disabled={busy}
                          className={`mt-3 ${SECONDARY_BUTTON}`}
                        >
                          Quitar de la lista
                        </button>
                      </div>
                    )}

                    {employment?.active && !employment.accepted && (
                      <div className={`mt-4 ${WARNING_BOX}`}>
                        <p className="font-semibold">
                          Falta que ella acepte la relación laboral.
                        </p>
                        <p className="mt-1">
                          Para proteger su historial, nadie puede pagarle ni
                          sumar a su pasaporte sin su permiso. Pídele que abra
                          su app de trabajadora y acepte tu oferta; después vas
                          a poder pagarle desde aquí.
                        </p>
                      </div>
                    )}

                    {employment && !employment.active && (
                      <p className={`mt-4 ${WARNING_BOX}`}>
                        Esta relación está inactiva. Vuelve a registrarla desde
                        &quot;Agregar&quot; para reactivarla y conservar su
                        historial.
                      </p>
                    )}
                  </div>

                  {pendingAdvance && (
                    <div className="rounded-3xl border border-coral/30 bg-coral/5 p-6 shadow-[0_1px_2px_rgba(15,27,45,0.04),0_12px_32px_rgba(15,27,45,0.06)]">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-coral">
                            Adelanto pendiente
                          </p>
                          <p className="mt-1 text-2xl font-extrabold tabular-nums text-tinta">
                            {formatUsdc(pendingAdvance.amount)}
                          </p>
                          <p className="mt-1 max-w-xl text-sm leading-relaxed text-tinta/70">
                            Tu trabajadora pidió este adelanto. Se descuenta
                            solo de su próximo sueldo, sin intereses.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={handleApproveAdvance}
                            disabled={
                              busy ||
                              !employment?.active ||
                              !employment.accepted
                            }
                            className={DARK_BUTTON}
                          >
                            {actionKind === "approve" && actionStep && (
                              <Spinner />
                            )}
                            {actionKind === "approve" && actionStep
                              ? "Aprobando…"
                              : "Aprobar"}
                          </button>
                          <button
                            type="button"
                            onClick={handleRejectAdvance}
                            disabled={busy}
                            className={SECONDARY_BUTTON}
                          >
                            {actionKind === "reject" && actionStep && (
                              <Spinner />
                            )}
                            {actionKind === "reject" && actionStep
                              ? "Rechazando…"
                              : "Rechazar"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeAdvance && activeAdvance.outstanding > 0n && (
                    <div className="rounded-2xl border border-tinta/10 bg-white px-5 py-4 text-sm text-tinta/70 shadow-sm">
                      <span className="font-semibold text-tinta">
                        Adelanto activo:
                      </span>{" "}
                      quedan {formatUsdc(activeAdvance.outstanding)} por
                      descontar de su próximo sueldo.
                    </div>
                  )}

                  {employment?.active && employment.accepted && (
                    <div className={CARD_CLASS}>
                      <h3 className="text-xl font-extrabold tracking-tight text-tinta">
                        Pagar sueldo
                      </h3>
                      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-tinta/60">
                        En una sola operación se descuenta el adelanto, se
                        guarda el fondo de emergencia y se transfiere el resto.
                      </p>

                      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                        <div>
                          <label
                            htmlFor="salary-amount"
                            className="text-sm font-semibold text-tinta"
                          >
                            Monto a pagar (USDC)
                          </label>
                          <div className="relative">
                            <input
                              id="salary-amount"
                              type="text"
                              inputMode="decimal"
                              value={salaryInput}
                              onChange={(event) =>
                                handleSalaryChange(event.target.value)
                              }
                              disabled={busy}
                              className={`${INPUT_CLASS} pr-16 text-xl font-bold tabular-nums`}
                            />
                            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-tinta/50">
                              USDC
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-tinta/60">
                            Sueldo pactado: {formatUsdc(employment.salary)}.
                            Puedes ajustar el monto de este pago.
                          </p>
                          {salaryError && (
                            <p role="alert" className={`mt-3 ${ERROR_BOX}`}>
                              {salaryError}
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-3">
                            <h4 className="text-sm font-semibold text-tinta">
                              Vista previa del split
                            </h4>
                            <span className="text-xs text-tinta/50">
                              Calculada por el contrato
                            </span>
                          </div>
                          <div className="mt-3">
                            {salaryError ? (
                              <div className="rounded-2xl border border-dashed border-tinta/20 px-4 py-5 text-sm text-tinta/60">
                                Ingresa un monto válido para ver la vista
                                previa.
                              </div>
                            ) : previewError ? (
                              <div role="alert" className={ERROR_BOX}>
                                <p>{previewError}</p>
                                <button
                                  type="button"
                                  onClick={handleRetryPreview}
                                  disabled={busy}
                                  className={`mt-3 ${SECONDARY_BUTTON}`}
                                >
                                  Reintentar
                                </button>
                              </div>
                            ) : preview ? (
                              <SplitPreview record={preview} />
                            ) : (
                              <div>
                                <SplitSkeleton />
                                <p
                                  role="status"
                                  aria-live="polite"
                                  className="mt-3 text-sm text-tinta/60"
                                >
                                  Calculando vista previa…
                                </p>
                              </div>
                            )}
                          </div>
                          <p className="mt-3 text-xs text-tinta/50">
                            La vista previa es una simulación: todavía no sacás
                            plata de tu billetera.
                          </p>
                        </div>
                      </div>

                      {actionError?.kind === "pay" && (
                        <p role="alert" className={`mt-5 ${ERROR_BOX}`}>
                          {actionError.message}
                        </p>
                      )}

                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handlePay}
                          disabled={!canPay}
                          className={PRIMARY_BUTTON}
                        >
                          {actionKind === "pay" && actionStep && <Spinner />}
                          {payButtonLabel()}
                        </button>
                        {actionKind === "pay" && actionStep && (
                          <p
                            role="status"
                            aria-live="polite"
                            className="text-sm font-medium text-tinta/70"
                          >
                            {STEP_LABEL[actionStep]}
                          </p>
                        )}
                      </div>

                      {receipt?.kind === "pay" && receipt.payment && (
                        <div
                          role="status"
                          aria-live="polite"
                          className="mt-6 rounded-3xl border border-success/30 bg-success/5 p-5"
                        >
                          <p className="text-sm font-bold text-success-ink">
                            ✓ Pago confirmado
                          </p>
                          <p className="mt-1 text-xs text-tinta/60">
                            Esto es lo que se ejecutó en la cadena:
                          </p>
                          <div className="mt-3">
                            <SplitPreview record={receipt.payment} compact />
                          </div>
                          {!receipt.payment.counted && (
                            <p className="mt-3 text-xs leading-relaxed text-tinta/70">
                              Ya había un pago en este período: el dinero llegó,
                              pero este pago extra no suma a su historial
                              crediticio. Solo cuenta un pago por período.
                            </p>
                          )}
                          <TxLink hash={receipt.hash} />
                        </div>
                      )}
                    </div>
                  )}

                  <div className={CARD_CLASS}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-xl font-extrabold tracking-tight text-tinta">
                        Historial de pagos
                      </h3>
                      <span className="text-xs text-tinta/50">
                        {workerHistory.length}{" "}
                        {workerHistory.length === 1 ? "pago" : "pagos"}
                      </span>
                    </div>

                    {selectedInfo?.loading ? (
                      <div className="mt-4 space-y-3">
                        {[0, 1].map((item) => (
                          <div
                            key={item}
                            className="h-24 animate-pulse rounded-2xl bg-tinta/10 motion-reduce:animate-none"
                          />
                        ))}
                      </div>
                    ) : selectedInfo?.error ? (
                      <div role="alert" className={`mt-4 ${ERROR_BOX}`}>
                        <p>{selectedInfo.error}</p>
                        <button
                          type="button"
                          onClick={reloadSelectedWorker}
                          disabled={busy}
                          className={`mt-3 ${SECONDARY_BUTTON}`}
                        >
                          Reintentar
                        </button>
                      </div>
                    ) : workerHistory.length === 0 ? (
                      <div className="mt-4 rounded-2xl border border-dashed border-tinta/20 px-5 py-8 text-center">
                        <Image
                          src="/brand/mark.svg"
                          alt=""
                          aria-hidden="true"
                          width={36}
                          height={26}
                          unoptimized
                          className="mx-auto"
                        />
                        <p className="mt-3 text-sm font-semibold text-tinta">
                          Todavía no hay pagos con esta trabajadora
                        </p>
                        <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-tinta/60">
                          Paga su primer sueldo para empezar a construir su
                          historial.
                        </p>
                      </div>
                    ) : (
                      <ul className="mt-4 divide-y divide-tinta/10">
                        {workerHistory.map((record, index) => (
                          <li
                            key={`${record.ledger}-${index}`}
                            className="py-4 first:pt-0 last:pb-0"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-tinta">
                                  {formatTimestamp(record.timestamp)}
                                </span>
                                {record.counted ? (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                      record.on_time
                                        ? "bg-success/10 text-success-ink"
                                        : "bg-warning/10 text-[#7a4f08]"
                                    }`}
                                  >
                                    {record.on_time ? "A tiempo" : "Tarde"}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-tinta/10 px-2 py-0.5 text-xs font-semibold text-tinta/70">
                                    Pago extra · no suma
                                  </span>
                                )}
                              </div>
                              <span className="text-base font-bold tabular-nums text-tinta">
                                {formatUsdc(record.gross)}
                              </span>
                            </div>
                            <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-3">
                              <div>
                                <dt className="text-tinta/50">
                                  Adelanto descontado
                                </dt>
                                <dd className="mt-0.5 font-semibold tabular-nums text-tinta">
                                  {formatUsdc(record.repaid)}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-tinta/50">
                                  Fondo de emergencia
                                </dt>
                                <dd className="mt-0.5 font-semibold tabular-nums text-coral">
                                  {formatUsdc(record.emergency)}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-tinta/50">
                                  Le llegó a tu trabajadora
                                </dt>
                                <dd className="mt-0.5 font-semibold tabular-nums text-tinta">
                                  {formatUsdc(record.net)}
                                </dd>
                              </div>
                            </dl>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}
