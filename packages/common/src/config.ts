/**
 * Shared, env-driven configuration with Base Sepolia testnet defaults.
 * Flip NETWORK/FACILITATOR_URL via env for the mainnet demo.
 */

/** CAIP-2 network identifier, e.g. `eip155:84532`. */
export type Caip2 = `${string}:${string}`;

/** CAIP-2 network id. Base Sepolia by default; Base mainnet is eip155:8453. */
export const NETWORK = (process.env.NETWORK ?? "eip155:84532") as Caip2;

/** x402 facilitator. Public testnet facilitator by default. */
export const FACILITATOR_URL =
  process.env.FACILITATOR_URL ?? "https://x402.org/facilitator";

/** Per-call price for gated services, as an x402 price string. */
export const PRICE_USDC = process.env.PRICE_USDC ?? "$0.01";

/** Registry base URL. */
export const REGISTRY_URL = process.env.REGISTRY_URL ?? "http://localhost:3000";

/** awal --chain value derived from the CAIP-2 network id. */
export function awalChain(network: string = NETWORK): string {
  return network === "eip155:8453" ? "base" : "base-sepolia";
}

/** Basescan base URL for the active network (for clickable tx links). */
export function basescanBase(network: string = NETWORK): string {
  return network === "eip155:8453"
    ? "https://basescan.org"
    : "https://sepolia.basescan.org";
}

/** Build a clickable Basescan tx URL. */
export function basescanTx(txHash: string, network: string = NETWORK): string {
  return `${basescanBase(network)}/tx/${txHash}`;
}
