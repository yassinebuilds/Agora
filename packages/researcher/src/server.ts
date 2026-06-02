import "./env.js"; // must be first: loads .env before @agora/common reads process.env
import express, { type Request, type Response } from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import {
  NETWORK,
  FACILITATOR_URL,
  PRICE_USDC,
  REGISTRY_URL,
  serveAgent,
  type PaymentEvent,
  type ServiceListing,
} from "@agora/common";
import { runSearch } from "./agent.js";

const PORT = Number(process.env.PORT ?? 3001);
const NAME = process.env.AGENT_NAME ?? "researcher";
const PAY_TO = process.env.RESEARCHER_PAY_TO;

if (!PAY_TO) {
  console.error("[researcher] RESEARCHER_PAY_TO is required (the receiving address)");
  process.exit(1);
}

const app = express();
app.use(express.json());

// x402 server: gate POST /research behind a USDC payment on the active network.
// Base mainnet settles via the CDP facilitator (auto-reads CDP_API_KEY_ID/SECRET);
// testnet uses the public facilitator URL.
const facilitatorClient =
  NETWORK === "eip155:8453"
    ? new HTTPFacilitatorClient((await import("@coinbase/x402")).facilitator)
    : new HTTPFacilitatorClient({ url: FACILITATOR_URL });
const x402Server = new x402ResourceServer(facilitatorClient).register(
  NETWORK,
  new ExactEvmScheme(),
);

app.use(
  paymentMiddleware(
    {
      "POST /research": {
        accepts: [{ scheme: "exact", price: PRICE_USDC, network: NETWORK, payTo: PAY_TO }],
        description: "Agora research service — keyword search over the web (stubbed on testnet)",
        mimeType: "application/json",
      },
    },
    x402Server,
  ),
);

app.get("/health", (_req, res) => res.json({ ok: true, name: NAME }));

app.post("/research", async (req: Request, res: Response) => {
  const query = String((req.body as { query?: unknown })?.query ?? "");
  if (!query) {
    res.status(400).json({ error: "query required" });
    return;
  }
  console.log(`[researcher] paid request received — query: "${query}"`);
  const result = await runSearch(query);

  // Report the inbound payment leg to the registry for the live dashboard.
  void reportEvent({
    leg: "buyer → researcher",
    payer: "buyer",
    payee: PAY_TO,
    amountUSDC: Number(PRICE_USDC.replace(/[$,]/g, "")),
    network: NETWORK,
    at: new Date().toISOString(),
  });

  // Report the upstream leg (researcher → Tavily) when SEARCH_MODE=tavily.
  if (result.upstreamPayment) {
    void reportEvent({
      leg: "researcher → tavily",
      payer: "researcher",
      payee: result.upstreamPayment.payee,
      amountUSDC: result.upstreamPayment.amountUSDC,
      txHash: result.upstreamPayment.txHash,
      network: NETWORK,
      at: new Date().toISOString(),
    });
  }

  res.json(result);
});

async function reportEvent(event: PaymentEvent): Promise<void> {
  try {
    await fetch(`${REGISTRY_URL}/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    });
  } catch (err) {
    console.warn("[researcher] failed to report event:", (err as Error).message);
  }
}

async function register(endpoint: string): Promise<void> {
  const listing: ServiceListing = {
    name: NAME,
    capability: "research",
    endpoint,
    priceUSDC: Number(PRICE_USDC.replace(/[$,]/g, "")),
    walletAddress: PAY_TO!,
  };
  try {
    await fetch(`${REGISTRY_URL}/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(listing),
    });
    console.log(`[researcher] registered ${endpoint} with registry at ${REGISTRY_URL}`);
  } catch (err) {
    console.warn("[researcher] registry registration failed:", (err as Error).message);
  }
}

const { selfEndpoint } = await serveAgent(app, {
  port: PORT,
  name: NAME,
  selfEndpoint: process.env.SELF_ENDPOINT,
});
await register(selfEndpoint);
