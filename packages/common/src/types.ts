export type Capability = "research" | "write" | "fact-check";

/** A service an agent advertises in the registry. */
export interface ServiceListing {
  name: string;
  capability: Capability;
  /** Base URL of the agent's x402-gated endpoint, e.g. http://localhost:3001 */
  endpoint: string;
  priceUSDC: number;
  walletAddress: string;
}

/** One x402 payment leg, reported to the registry for the live dashboard. */
export interface PaymentEvent {
  /** Human label, e.g. "buyer → researcher". */
  leg: string;
  payer: string;
  payee: string;
  /** Amount in USDC (decimal, e.g. 0.01). */
  amountUSDC: number;
  /** On-chain settlement tx hash, if available. */
  txHash?: string;
  /** Network CAIP-2 id, e.g. eip155:84532. */
  network: string;
  /** ISO timestamp. */
  at: string;
}
