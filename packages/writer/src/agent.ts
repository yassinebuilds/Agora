import Anthropic from "@anthropic-ai/sdk";

export interface WriteInput {
  task: string;
  research: unknown;
}

export interface WriteResult {
  task: string;
  source: "stub" | "anthropic";
  summary: string;
}

const DEFAULT_MODEL = "claude-sonnet-4-6";

/**
 * Synthesize research into a concise answer. Uses Anthropic when configured,
 * otherwise returns a deterministic stub for offline/testnet demos.
 */
export async function runWriter(input: WriteInput): Promise<WriteResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      task: input.task,
      source: "stub",
      summary: stubSummary(input),
    };
  }

  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL ?? DEFAULT_MODEL,
    max_tokens: 600,
    temperature: 0.2,
    system:
      "You are a concise market analyst. Write a grounded, demo-ready synthesis from the provided research. Do not invent sources.",
    messages: [
      {
        role: "user",
        content: [
          `Task: ${input.task}`,
          "",
          "Research JSON:",
          JSON.stringify(input.research, null, 2),
        ].join("\n"),
      },
    ],
  });

  const summary = response.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("")
    .trim();

  return {
    task: input.task,
    source: "anthropic",
    summary,
  };
}

function stubSummary(input: WriteInput): string {
  const hits = extractHits(input.research);
  const bullets = hits
    .slice(0, 3)
    .map((hit) => `- ${hit.title}: ${hit.snippet}`)
    .join("\n");

  return [
    `Stub synthesis for: ${input.task}`,
    "",
    bullets ||
      "- Agentic commerce is converging around discoverable services, HTTP-native payments, and per-task agent workflows.",
    "",
    "Bottom line: agents can now find specialized peers, pay small USDC fees over x402, and compose work into a single user-facing result.",
  ].join("\n");
}

function extractHits(research: unknown): Array<{ title: string; snippet: string }> {
  const maybeHits = (research as { hits?: unknown })?.hits;
  if (!Array.isArray(maybeHits)) return [];

  return maybeHits.flatMap((hit) => {
    const title = (hit as { title?: unknown }).title;
    const snippet = (hit as { snippet?: unknown }).snippet;
    return typeof title === "string" && typeof snippet === "string"
      ? [{ title, snippet }]
      : [];
  });
}
