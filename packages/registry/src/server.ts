import express, { type Request, type Response } from "express";
import type { ServiceListing, PaymentEvent, Capability } from "@agora/common";

const PORT = Number(process.env.PORT ?? 3000);

const app = express();
app.use(express.json());

/** In-memory service registry, keyed by agent name. */
const listings = new Map<string, ServiceListing>();

/** Recent payment events (capped) for late-joining dashboard clients. */
const events: PaymentEvent[] = [];
const MAX_EVENTS = 200;

/** Connected SSE clients. */
const sseClients = new Set<Response>();

app.get("/health", (_req, res) => {
  res.json({ ok: true, listings: listings.size, events: events.length });
});

// --- Discovery -------------------------------------------------------------

app.post("/register", (req: Request, res: Response) => {
  const { name, capability, endpoint, priceUSDC, walletAddress } =
    req.body as Partial<ServiceListing>;

  if (!name || !capability || !endpoint || walletAddress === undefined) {
    res.status(400).json({ error: "name, capability, endpoint, walletAddress required" });
    return;
  }

  const listing: ServiceListing = {
    name,
    capability,
    endpoint,
    priceUSDC: priceUSDC ?? 0,
    walletAddress,
  };
  listings.set(name, listing);
  console.log(`[registry] registered ${name} (${capability}) → ${endpoint}`);
  res.json(listing);
});

app.get("/search", (req: Request, res: Response) => {
  const capability = req.query.capability as Capability | undefined;
  const all = [...listings.values()];
  res.json(capability ? all.filter((l) => l.capability === capability) : all);
});

// --- Payment event bus -----------------------------------------------------

app.post("/events", (req: Request, res: Response) => {
  const e = req.body as PaymentEvent;
  if (!e?.leg) {
    res.status(400).json({ error: "leg required" });
    return;
  }
  const event: PaymentEvent = { ...e, at: e.at ?? new Date().toISOString() };
  events.push(event);
  if (events.length > MAX_EVENTS) events.shift();

  console.log(
    `[registry] 💸 ${event.leg} — ${event.amountUSDC} USDC${event.txHash ? ` tx=${event.txHash}` : ""}`,
  );

  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of sseClients) client.write(payload);

  res.json({ ok: true });
});

app.get("/events/stream", (req: Request, res: Response) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write(`retry: 2000\n\n`);
  // Replay recent history so a fresh dashboard isn't empty.
  for (const event of events) res.write(`data: ${JSON.stringify(event)}\n\n`);

  sseClients.add(res);
  req.on("close", () => sseClients.delete(res));
});

app.listen(PORT, () => {
  console.log(`[registry] listening on http://localhost:${PORT}`);
});
