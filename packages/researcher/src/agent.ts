import { awalPay } from "@agora/common";

const TAVILY_URL = "https://x402.tavily.com/search";

export interface ResearchHit {
  title: string;
  url: string;
  snippet: string;
}

export interface ResearchResult {
  query: string;
  source: "stub" | "tavily";
  hits: ResearchHit[];
  /** Set when this leg paid an upstream x402 service (Tavily), for the dashboard. */
  upstreamPayment?: { payee: string; amountUSDC: number; txHash?: string };
}

interface TavilyResponse {
  answer?: string;
  results?: Array<{ title?: string; url?: string; content?: string }>;
}

/**
 * Run a search for `query`. Pluggable via SEARCH_MODE:
 *  - "stub" (default): canned, clearly-labeled results — works offline on testnet.
 *  - "tavily": pay Tavily's x402 search endpoint (mainnet; needs a funded wallet).
 */
export async function runSearch(query: string): Promise<ResearchResult> {
  const mode = (process.env.SEARCH_MODE ?? "stub") as ResearchResult["source"];

  if (mode === "tavily") {
    const maxUSDC = Number(process.env.TAVILY_MAX_USDC ?? 0.02);
    const res = await awalPay(TAVILY_URL, {
      method: "POST",
      body: {
        query,
        search_depth: "advanced",
        topic: "general",
        max_results: 5,
        include_answer: true,
      },
      maxUSDC,
    });
    console.log(`[researcher] paid Tavily x402${res.txHash ? ` tx=${res.txHash}` : ""}`);

    const data = res.data as TavilyResponse;
    const hits: ResearchHit[] = (data.results ?? []).slice(0, 5).map((r) => ({
      title: r.title ?? "(untitled)",
      url: r.url ?? "",
      snippet: r.content ?? "",
    }));

    return {
      query,
      source: "tavily",
      hits,
      upstreamPayment: {
        payee: res.payee ?? "tavily",
        amountUSDC: res.amountUSDC ?? maxUSDC,
        txHash: res.txHash,
      },
    };
  }

  return {
    query,
    source: "stub",
    hits: [
      {
        title: "[STUB] Agentic commerce momentum in 2026",
        url: "https://example.com/agentic-commerce",
        snippet:
          "Stubbed result: agents increasingly transact autonomously using HTTP-native payment rails such as x402 over USDC on Base.",
      },
      {
        title: "[STUB] x402 protocol adoption",
        url: "https://example.com/x402",
        snippet:
          "Stubbed result: the x402 standard returns HTTP 402 with payment requirements, enabling per-call machine payments without accounts.",
      },
      {
        title: "[STUB] Marketplaces for AI services",
        url: "https://example.com/agent-marketplaces",
        snippet:
          "Stubbed result: registries let agents discover and hire one another, paying per request for research, writing, and verification.",
      },
    ],
  };
}
