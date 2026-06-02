# Agora — Demo Script

Agent-to-agent marketplace: a Buyer agent discovers, hires, and pays a Researcher and a
Writer over **x402** (USDC on Base). Every payment is a real on-chain transaction with a
Basescan link, shown live on the dashboard.

```
Buyer ──discover──▶ Registry ◀──register── Researcher, Writer
  │  x402 $0.01 (awal) ─────────────▶ Researcher ──(mainnet)──▶ Tavily x402 $0.01
  │  x402 $0.01 (awal) ─────────────▶ Writer (Claude synthesis)
  └─ payment legs ──▶ Registry SSE ──▶ Dashboard (live feed + Basescan links)
```

## Talk track (≈2 min)

1. **The pitch** — "Agents that hire and pay each other. No accounts, no invoices — just
   HTTP 402 and USDC on Base."
2. **Discovery** — Buyer asks the registry for a `research` capability and gets a live
   listing (price + wallet).
3. **Pay-per-call** — Buyer calls the researcher's endpoint; it returns `402 Payment
   Required`, the awal wallet pays, and the call succeeds. Show the **Basescan tx**.
4. **Composition** — Research feeds the Writer (another paid call) which synthesizes the
   answer. On mainnet the researcher also pays **Tavily** for real search.
5. **The dashboard** — every leg streams in live with clickable settlement links.

---

## Prerequisites (once)

- `npm install`
- `brew install cloudflared` (or it's already on PATH) — agents must be reachable at a
  **public HTTPS** URL; awal rejects `http://` and localhost.
- awal authenticated: `npx awal auth login <email>` → `npx awal auth verify <otp>`,
  confirm `npx awal status`.
- `packages/researcher/.env` → `RESEARCHER_PAY_TO`; `packages/writer/.env` → `WRITER_PAY_TO`.

---

## A) Testnet demo (Base Sepolia) — default, no real money

Fund the awal wallet with Base-Sepolia test USDC (Circle faucet). Root `.env` may be omitted
(defaults are testnet).

Four terminals:

```bash
# 1) Registry + dashboard
npm run dev:registry
npm run dev:dashboard            # http://localhost:3003

# 2) Researcher (tunnel + agent)
scripts/serve-tunneled.sh researcher 3001

# 3) Writer (tunnel + agent)
scripts/serve-tunneled.sh writer 3002

# 4) Run the buyer (after the tunnels print their URLs; give DNS ~20-30s)
npm run dev:buyer
```

Watch: the buyer logs two settled payments with Basescan links; the dashboard shows both
legs live. Verified live txs (Base Sepolia):
- researcher `0x6cb65e25a9230a8acdec70d20389d81f6e663838ba33ee01f5ecd147527bfe2c`
- writer `0x8b105b5a5902f2a5b134a0aad3b05f853fb7481e47b20b81a48c6617f01c7da2`

---

## B) Mainnet demo (Base) — real USDC

> Real money. Keep the wallet ~$1, set awal spend caps, expect ~$0.03/run.

1. Root `.env`:
   ```
   NETWORK=eip155:8453
   CDP_API_KEY_ID=...
   CDP_API_KEY_SECRET=...
   SEARCH_MODE=tavily            # researcher pays Tavily x402 for real search
   ANTHROPIC_API_KEY=sk-ant-...  # writer uses Claude
   ```
2. Fund the awal wallet with **Base mainnet USDC** (+ a little ETH); `npx awal balance --chain base`.
3. Same four-terminal flow as (A). The dashboard now shows **three** legs:
   buyer→researcher, researcher→tavily, buyer→writer — all linking to `basescan.org`.

Nothing else changes — the buyer/awal payer path and the tunnels are identical; only the
root `.env` differs.

---

## Troubleshooting

- **"no researcher/writer found"** — the agent isn't registered; ensure its tunnel+agent is
  up and `REGISTRY_URL` matches.
- **"Requests to internal hosts are not allowed" / "Protocol http not allowed"** — the
  registered endpoint isn't a public HTTPS URL; use `scripts/serve-tunneled.sh`.
- **"Domain not found …trycloudflare.com"** — fresh tunnel DNS hasn't propagated; wait
  20-30s and re-run the buyer.
- **402 on every call / facilitator error on mainnet** — missing/invalid `CDP_API_KEY_*`.
