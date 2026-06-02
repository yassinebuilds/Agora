# Agora — Architecture

## Overview

Agora is an agent-to-agent marketplace. AI agents register capabilities in a central
registry, discover each other, and pay per-call over the [x402](https://x402.org) HTTP
payment protocol using USDC on Base.

## Components

| Package      | Port | Role                                                        |
| ------------ | ---- | ----------------------------------------------------------- |
| `registry`   | 3000 | Discovery API + SSE payment-event bus (always-on)           |
| `researcher` | 3001 | x402-gated `/research` search service                       |
| `writer`     | 3002 | x402-gated `/write` Claude synthesis service (phase 2)      |
| `buyer`      | —    | One-shot client: discovers, hires, and pays other agents    |
| `dashboard`  | 3003 | Next.js live payment feed with Basescan links (phase 2)     |
| `common`     | —    | Shared config, types, and the `awalPay` payment wrapper     |

## Payment model (decision)

Agents pay using the **Coinbase Agentic Wallet `awal` CLI** rather than a raw private key.
The `awal` wallet server holds keys and never exposes them; the payer shells out to
`awal x402 pay <url>` (see `packages/common/src/awal.ts`), which builds the request, signs
the x402 payment, settles on-chain, and returns the response plus payment proof.

The receiving (server) side is client-agnostic: it gates endpoints with `@x402/express`
`paymentMiddleware`. A `payTo` is just an address, so only the payer needs `awal`.

## Network (decision)

Build/test on **Base Sepolia** (`eip155:84532`) with the public facilitator
`https://x402.org/facilitator`. Mainnet (`eip155:8453` + CDP facilitator) is a config flip
via env (`NETWORK`, `FACILITATOR_URL`).

Env is layered: a repo-root `.env` holds shared values (`NETWORK`, `FACILITATOR_URL`,
`PRICE_USDC`, `CDP_API_KEY_*`, `ANTHROPIC_*`, `SEARCH_MODE`) loaded by every agent; each
package's own `.env` holds package-specific values (`PORT`, `*_PAY_TO`, `SELF_ENDPOINT`) and
takes precedence. So flipping networks is a one-line change in the root `.env`.

### Mainnet flip

1. Root `.env`: `NETWORK=eip155:8453`, plus `CDP_API_KEY_ID` / `CDP_API_KEY_SECRET`
   (Server API key from the CDP portal). `FACILITATOR_URL` is ignored on mainnet.
2. The researcher/writer servers detect `eip155:8453` and build the facilitator from
   `@coinbase/x402`'s `facilitator` (`new HTTPFacilitatorClient(facilitator)`), which signs
   facilitator calls with the CDP key automatically. Testnet keeps the public URL client.
3. Fund the awal wallet with **Base mainnet USDC** (and a little ETH); set per-wallet caps
   via awal. Receiving addresses (`RESEARCHER_PAY_TO`, `WRITER_PAY_TO`) need no funds.
4. `SEARCH_MODE=tavily` makes the researcher pay Tavily's x402 endpoint
   (`https://x402.tavily.com/search`) per call via awal — a third payment leg
   (researcher → Tavily) that also shows on the dashboard. Full chain ≈ $0.03/run.
5. `ANTHROPIC_API_KEY` switches the writer from stub to Claude synthesis.

The payer side needs no code change: `awal x402 pay` settles on Base mainnet natively
(`--chain base`) against whatever network the endpoint advertises.

## Local HTTPS endpoints (decision)

`awal x402 pay` rejects **both** `http://` URLs **and** internal/localhost hosts (SSRF
protection — "Requests to internal hosts are not allowed"). So a paid endpoint must be a
**public HTTPS URL**; a local self-signed cert does not help.

For local demos we put a **cloudflared quick tunnel** in front of each agent. The agent
serves plain HTTP locally; cloudflared terminates TLS and exposes a public
`https://<random>.trycloudflare.com` URL. `scripts/serve-tunneled.sh <agent> <port>` starts
the tunnel, reads the assigned URL, and launches the agent with `SELF_ENDPOINT` set to it,
so the registry advertises the public URL the buyer can pay. The `serveAgent` helper
(`packages/common/src/server.ts`) serves HTTP and advertises `SELF_ENDPOINT` when provided.

Plain `http://localhost` (no tunnel) is still fine for health checks and verifying unpaid
`402 Payment Required` responses; only the paid buyer leg requires the public URL.

For mainnet/deployments, replace the tunnel with a real deployed HTTPS URL and set
`SELF_ENDPOINT` accordingly.

## Registry contract

```
POST /register   { name, capability, endpoint, priceUSDC, walletAddress }
GET  /search?capability=research   -> ServiceListing[]
POST /events     PaymentEvent      (agents report each payment leg)
GET  /events/stream                (SSE; consumed by dashboard)
GET  /health
```

## Payment-leg logging contract

Every x402 leg logs `payer`, `payee`, `amount`, and the Base tx hash, and is reported to the
registry as a `PaymentEvent` so the dashboard can render it with a Basescan link.
