# Agora — Task Tracker

## Phase 1: Vertical slice (Buyer → Researcher, one paid call on testnet)

- [x] Scaffold monorepo (workspaces, tsconfig, .gitignore, git init)
- [x] `packages/common`: config, types, awal wrapper
- [x] `packages/registry`: discovery API + SSE event bus
- [x] `packages/researcher`: x402-gated `/research` + stub search + self-registration
- [x] `packages/buyer`: discover researcher, pay via awal, log on-chain receipt
- [x] Install deps + `npm run typecheck` clean
- [x] Verify: researcher returns 402 unpaid with valid x402 v2 requirements (header)
- [x] Verify: buyer pays via awal; settlement confirmed on Basescan
      (live tx: 0x37f3ecfc1a031cc901c2e7c3e87274f5359ae5b878a33048cf1a7cd95f798eb6, Base Sepolia)

## Phase 2: Full demo

- [x] `packages/writer`: x402-gated `/write`, Claude synthesis
- [x] Buyer chains Researcher → Writer (two paid legs)
- [x] `packages/dashboard`: Next.js, SSE feed, clickable Basescan links
- [x] Mainnet flip (code/config): CDP facilitator wiring, Tavily search impl, layered root `.env`
- [ ] Mainnet flip (go live, needs user): CDP_API_KEY_* + Base-mainnet-funded awal wallet, then `NETWORK=eip155:8453`

## Manual prerequisites (user)

- [x] `npx awal auth login <email>` + `npx awal auth verify <otp>`
- [x] `npx awal address --chain base-sepolia --json` → payer address
- [x] Fund buyer wallet with Base-Sepolia test USDC (Circle faucet) — confirmed via live settle
- [x] Set `RESEARCHER_PAY_TO` in `packages/researcher/.env`
- [x] Expose agents with a public HTTPS URL (awal blocks http + localhost): `scripts/serve-tunneled.sh <agent> <port>` — cloudflared verified on researcher leg
- [ ] Set `WRITER_PAY_TO` in `packages/writer/.env` (created with a placeholder — change it)
- [x] Run full chain: registry + tunneled researcher + tunneled writer + buyer
      (live txs: 0x6cb65e25…527bfe2c researcher, 0x8b105b5a…f01c7da2 writer)
- [ ] `ANTHROPIC_API_KEY` in `packages/writer/.env` (optional; falls back to stub synthesis)
