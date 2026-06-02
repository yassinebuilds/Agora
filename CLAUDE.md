# Agora

Agent-to-agent marketplace where AI agents discover, hire, and pay each other via x402 on Base mainnet. Built for Agentic Commerce Build Day @ NYTechWeek.

## Project structure

```
agora/
├── packages/
│   ├── buyer/          # Buyer agent — discovers and hires other agents
│   ├── researcher/     # Researcher agent — x402-gated search service
│   ├── writer/         # Writer agent — x402-gated synthesis service
│   ├── registry/       # Service registry — agent discovery API
│   └── dashboard/      # Next.js live payment dashboard
├── docs/
│   ├── architecture.md
│   ├── tasks.md        # [ ] checkbox task tracker
│   └── demo-script.md
├── CLAUDE.md
└── package.json        # monorepo root (npm workspaces)
```

## Bash commands

- `npm run dev` — start all packages in parallel (via `concurrently`)
- `npm run dev:registry` — start registry only (port 3000)
- `npm run dev:researcher` — start researcher agent (port 3001)
- `npm run dev:writer` — start writer agent (port 3002)
- `npm run dev:buyer` — run buyer agent one-shot task
- `npm run dev:dashboard` — start Next.js dashboard (port 3003)
- `npm run build` — compile all TypeScript
- `npm run typecheck` — run tsc --noEmit across all packages
- `npm run lint` — run eslint
- `npx awal status` — check Coinbase Agentic Wallet auth
- `npx awal balance` — check USDC balance for current wallet

## Tech stack

- **Runtime**: Node.js 20+, TypeScript (ESM — use `import/export`, not `require`)
- **HTTP**: Express 5 for agent servers, Next.js 14 for dashboard
- **x402 client**: `@x402/fetch` — `wrapFetchWithPayment` wraps native fetch
- **x402 server**: `@x402/express` — middleware to gate endpoints behind payment
- **Wallets**: Coinbase Agentic Wallet via `awal` CLI; three wallets (buyer, researcher, writer)
- **Search**: Tavily x402 endpoint at `https://x402.tavily.com/search` ($0.01 USDC/call)
- **AI**: Anthropic SDK (`@anthropic-ai/sdk`) for Writer agent synthesis
- **Streaming**: Server-Sent Events (SSE) for real-time dashboard updates
- **Monorepo**: npm workspaces

## Code style

- TypeScript strict mode on everywhere (`"strict": true` in tsconfig)
- Destructure imports: `import { wrapFetchWithPayment } from "@x402/fetch"`
- Async/await throughout — no raw Promise chains
- Every x402 payment leg must log: payer, payee, amount, Base tx hash
- Keep agent logic in `src/agent.ts`, HTTP server setup in `src/server.ts`
- Error handling: always catch payment failures and log the raw x402 error response

## x402 payment pattern

Every inter-agent call uses this pattern — do not deviate:

```typescript
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { ExactEvmScheme, toClientEvmSigner } from "@x402/evm";

// Set up once per agent process
const paidFetch = wrapFetchWithPayment(fetch, x402client);

// Call another agent's x402-gated endpoint
const res = await paidFetch("http://localhost:3001/research", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ query: task }),
});

// Always capture and log the on-chain receipt
const receipt = res.headers.get("PAYMENT-RESPONSE");
console.log("Payment settled:", JSON.parse(atob(receipt!)));
```

## Service registry contract

Agents POST on startup, GET to discover peers:

```typescript
// Registration payload
{ name: string, capability: "research" | "write" | "fact-check",
  endpoint: string, priceUSDC: number, walletAddress: string }

// Discovery
GET /search?capability=research  →  ServiceListing[]
```

## Environment variables

Each agent package has its own `.env`. Never commit `.env` files.

```
# buyer/.env
AGENT_WALLET_KEY=0x...
REGISTRY_URL=http://localhost:3000
ANTHROPIC_API_KEY=sk-ant-...

# researcher/.env
AGENT_WALLET_KEY=0x...
REGISTRY_URL=http://localhost:3000
PORT=3001

# writer/.env
AGENT_WALLET_KEY=0x...
REGISTRY_URL=http://localhost:3000
ANTHROPIC_API_KEY=sk-ant-...
PORT=3002
```

## Workflow

- Typecheck after every set of changes: `npm run typecheck`
- Track tasks with checkboxes in `docs/tasks.md` — ask Claude to check them off
- Store architecture decisions in `docs/architecture.md`, not in CLAUDE.md
- Use `@docs/tasks.md` to reference task status mid-session
- For new sub-problems (e.g. "add a fact-checker agent"), use `/clear` first

## Demo constraints

- All payments use Base mainnet USDC — keep each wallet funded with ~$1 max
- Spending caps: set per-wallet cap to $0.10 via `awal` to prevent runaway spend
- Demo task is pre-loaded: "Summarize the latest developments in agentic commerce"
- Full chain cost per run: ~$0.03 (Researcher→Tavily $0.01 + Buyer→Researcher $0.01 + Buyer→Writer $0.01)
- Dashboard must show clickable Basescan links for every tx hash
