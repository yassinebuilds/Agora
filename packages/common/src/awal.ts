import { execFile } from "node:child_process";
import { Buffer } from "node:buffer";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const USDC_DECIMALS = 6;

export interface AwalPayOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  /** Request body (sent as JSON via -d). */
  body?: unknown;
  /** Max spend for this call in decimal USDC. Defaults to 0.02. */
  maxUSDC?: number;
  /** Extra headers as an object. */
  headers?: Record<string, string>;
}

export interface AwalPayResult {
  /** Best-effort extracted response body returned by the paid endpoint. */
  data: unknown;
  /** Best-effort on-chain settlement tx hash, if awal reports one. */
  txHash?: string;
  payer?: string;
  payee?: string;
  /** Decimal USDC amount paid, if reported. */
  amountUSDC?: number;
  /** Full parsed JSON from `awal x402 pay --json`, for inspection/logging. */
  raw: unknown;
}

function toAtomic(usdc: number): string {
  return String(Math.round(usdc * 10 ** USDC_DECIMALS));
}

/**
 * Make an x402-paid HTTP request by shelling out to the Coinbase Agentic
 * Wallet CLI (`awal x402 pay`). awal holds the keys and never exposes them: it
 * builds the request, signs/settles the x402 payment, and returns the response
 * plus payment proof. Requires a prior `awal auth login`.
 */
export async function awalPay(
  url: string,
  options: AwalPayOptions = {},
): Promise<AwalPayResult> {
  const { method = "POST", body, maxUSDC = 0.02, headers } = options;

  const args = ["awal", "x402", "pay", url, "-X", method, "--json", "--max-amount", toAtomic(maxUSDC)];
  if (body !== undefined) args.push("-d", JSON.stringify(body));
  if (headers) args.push("-h", JSON.stringify(headers));

  let stdout: string;
  try {
    ({ stdout } = await execFileAsync("npx", args, {
      maxBuffer: 10 * 1024 * 1024,
      env: process.env,
    }));
  } catch (err) {
    // Per CLAUDE.md: always log the raw x402 / payment error response.
    const e = err as { stdout?: string; stderr?: string; message?: string };
    console.error("[awalPay] payment failed:", e.stderr || e.stdout || e.message);
    throw new Error(`awal x402 pay failed: ${e.stderr || e.message}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    // awal didn't emit JSON (or printed extra lines) — surface raw text.
    return { data: stdout, raw: stdout };
  }

  return { ...extractFields(parsed), raw: parsed };
}

/**
 * awal's exact `--json` shape is not contractually documented, so we search a
 * few likely locations for the response body and payment proof. Adjust once the
 * real shape is confirmed against a live run.
 */
function extractFields(parsed: unknown): Omit<AwalPayResult, "raw"> {
  const obj = (parsed ?? {}) as Record<string, unknown>;
  const paymentHeader = decodePaymentResponseHeader(obj);

  const data =
    obj.data ?? obj.response ?? obj.body ?? obj.result ?? parsed;

  const payment = (obj.payment ?? obj.paymentResponse ?? obj.receipt ?? obj.settlement) as
    | Record<string, unknown>
    | undefined;

  const pick = (...keys: string[]): string | undefined => {
    for (const src of [obj, payment, paymentHeader]) {
      if (!src) continue;
      for (const k of keys) {
        const v = src[k];
        if (typeof v === "string" && v) return v;
      }
    }
    return undefined;
  };

  const txHash = pick("txHash", "transactionHash", "transaction", "hash", "tx");
  const payer = pick("payer", "from", "fromAddress");
  const payee = pick("payee", "to", "toAddress", "payTo");

  let amountUSDC: number | undefined;
  const amountRaw = (payment?.amount ?? obj.amount) as unknown;
  if (typeof amountRaw === "number") amountUSDC = amountRaw;
  else if (typeof amountRaw === "string") {
    const n = Number(amountRaw.replace(/[$,]/g, ""));
    if (!Number.isNaN(n)) amountUSDC = n > 1000 ? n / 10 ** USDC_DECIMALS : n;
  }

  return { data, txHash, payer, payee, amountUSDC };
}

function decodePaymentResponseHeader(
  obj: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const headers = obj.headers as Record<string, unknown> | undefined;
  const encoded = headers?.["PAYMENT-RESPONSE"] ?? headers?.["payment-response"];
  if (typeof encoded !== "string") return undefined;

  try {
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    const parsed = JSON.parse(decoded) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
