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
import { runWriter } from "./agent.js";

const PORT = Number(process.env.PORT ?? 3002);
const NAME = process.env.AGENT_NAME ?? "writer";
const PAY_TO = process.env.WRITER_PAY_TO;

if (!PAY_TO) {
  console.error("[writer] WRITER_PAY_TO is required (the receiving address)");
  process.exit(1);
}

const app = express();
app.use(express.json());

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
      "POST /write": {
        accepts: [{ scheme: "exact", price: PRICE_USDC, network: NETWORK, payTo: PAY_TO }],
        description: "Agora writing service — synthesizes research into a concise answer",
        mimeType: "application/json",
      },
    },
    x402Server,
  ),
);

app.get("/health", (_req, res) => res.json({ ok: true, name: NAME }));

app.post("/write", async (req: Request, res: Response) => {
  const body = req.body as { task?: unknown; research?: unknown };
  const task = String(body.task ?? "");
  if (!task) {
    res.status(400).json({ error: "task required" });
    return;
  }

  console.log(`[writer] paid request received — task: "${task}"`);
  const result = await runWriter({ task, research: body.research });

  void reportEvent({
    leg: "buyer → writer",
    payer: "buyer",
    payee: PAY_TO,
    amountUSDC: Number(PRICE_USDC.replace(/[$,]/g, "")),
    network: NETWORK,
    at: new Date().toISOString(),
  });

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
    console.warn("[writer] failed to report event:", (err as Error).message);
  }
}

async function register(endpoint: string): Promise<void> {
  const listing: ServiceListing = {
    name: NAME,
    capability: "write",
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
    console.log(`[writer] registered ${endpoint} with registry at ${REGISTRY_URL}`);
  } catch (err) {
    console.warn("[writer] registry registration failed:", (err as Error).message);
  }
}

const { selfEndpoint } = await serveAgent(app, {
  port: PORT,
  name: NAME,
  selfEndpoint: process.env.SELF_ENDPOINT,
});
await register(selfEndpoint);
