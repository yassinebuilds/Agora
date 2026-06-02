import "./env.js"; // must be first: loads .env before @agora/common reads process.env
import {
  REGISTRY_URL,
  NETWORK,
  awalPay,
  basescanTx,
  type ServiceListing,
  type PaymentEvent,
} from "@agora/common";

const DEFAULT_TASK = "Summarize the latest developments in agentic commerce";

async function discover(capability: string): Promise<ServiceListing[]> {
  const res = await fetch(`${REGISTRY_URL}/search?capability=${capability}`);
  if (!res.ok) throw new Error(`registry /search failed: ${res.status}`);
  return (await res.json()) as ServiceListing[];
}

function assertHttpsEndpoint(listing: ServiceListing): void {
  const protocol = new URL(listing.endpoint).protocol;
  if (protocol !== "https:") {
    throw new Error(
      [
        `"${listing.name}" registered ${listing.endpoint}, but awal x402 pay requires HTTPS endpoints.`,
        "Expose the service through an HTTPS tunnel or deployment and set SELF_ENDPOINT before starting the agent.",
      ].join(" "),
    );
  }
}

async function reportEvent(event: PaymentEvent): Promise<void> {
  try {
    await fetch(`${REGISTRY_URL}/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    });
  } catch (err) {
    console.warn("[buyer] failed to report event:", (err as Error).message);
  }
}

function logPayment(label: string, result: Awaited<ReturnType<typeof awalPay>>, listing: ServiceListing): number {
  const amount = result.amountUSDC ?? listing.priceUSDC;
  console.log(`[buyer] ✅ ${label} payment settled`);
  console.log(`        payer:  ${result.payer ?? "buyer (awal wallet)"}`);
  console.log(`        payee:  ${result.payee ?? listing.walletAddress}`);
  console.log(`        amount: ${amount} USDC`);
  if (result.txHash) {
    console.log(`        tx:     ${result.txHash}`);
    console.log(`        link:   ${basescanTx(result.txHash)}`);
  } else {
    console.log("        tx:     (not reported by awal — inspect raw payload below)");
    console.log(`        raw:    ${JSON.stringify(result.raw)}`);
  }
  return amount;
}

async function reportBuyerPayment(
  leg: string,
  result: Awaited<ReturnType<typeof awalPay>>,
  listing: ServiceListing,
  amountUSDC: number,
): Promise<void> {
  await reportEvent({
    leg,
    payer: result.payer ?? "buyer",
    payee: result.payee ?? listing.walletAddress,
    amountUSDC,
    txHash: result.txHash,
    network: NETWORK,
    at: new Date().toISOString(),
  });
}

async function main(): Promise<void> {
  const task = process.argv.slice(2).join(" ") || DEFAULT_TASK;
  console.log(`[buyer] task: "${task}"`);

  // 1. Discover a researcher via the registry.
  const researchers = await discover("research");
  if (researchers.length === 0) {
    throw new Error("no researcher found in registry — is it running and registered?");
  }
  const researcher = researchers[0]!;
  assertHttpsEndpoint(researcher);
  console.log(
    `[buyer] hiring "${researcher.name}" at ${researcher.endpoint} (${researcher.priceUSDC} USDC)`,
  );

  // 2. Pay + call its x402-gated endpoint via the awal wallet.
  const researchUrl = `${researcher.endpoint}/research`;
  const researchResult = await awalPay(researchUrl, {
    method: "POST",
    body: { query: task },
    maxUSDC: Math.max(researcher.priceUSDC * 1.5, 0.02),
  });

  // 3. Log the on-chain receipt per the payment-leg contract.
  const researchAmount = logPayment("researcher", researchResult, researcher);

  // 4. Report the leg to the registry (dashboard feed).
  await reportBuyerPayment("buyer → researcher", researchResult, researcher, researchAmount);

  // 5. Show what we paid for.
  console.log("\n[buyer] research result:");
  console.log(JSON.stringify(researchResult.data, null, 2));

  // 6. Discover a writer and pay it to synthesize the research.
  const writers = await discover("write");
  if (writers.length === 0) {
    throw new Error("no writer found in registry — is it running and registered?");
  }
  const writer = writers[0]!;
  assertHttpsEndpoint(writer);
  console.log(
    `\n[buyer] hiring "${writer.name}" at ${writer.endpoint} (${writer.priceUSDC} USDC)`,
  );

  const writeUrl = `${writer.endpoint}/write`;
  const writeResult = await awalPay(writeUrl, {
    method: "POST",
    body: { task, research: researchResult.data },
    maxUSDC: Math.max(writer.priceUSDC * 1.5, 0.02),
  });

  const writeAmount = logPayment("writer", writeResult, writer);
  await reportBuyerPayment("buyer → writer", writeResult, writer, writeAmount);

  console.log("\n[buyer] final synthesis:");
  console.log(JSON.stringify(writeResult.data, null, 2));
}

main().catch((err) => {
  console.error("[buyer] failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
