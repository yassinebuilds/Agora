import type { Express } from "express";

export interface ServeOptions {
  port: number;
  name: string;
  /**
   * Public URL to advertise in the registry. `awal x402 pay` rejects http:// and
   * internal/localhost hosts, so paid runs must set this to a public HTTPS URL
   * (e.g. a cloudflared tunnel). Defaults to http://localhost:<port> for local
   * health checks and unpaid 402 verification.
   */
  selfEndpoint?: string;
}

export interface ServeResult {
  /** The URL this agent registers with the registry. */
  selfEndpoint: string;
}

/**
 * Start an agent's Express app over HTTP. TLS is terminated by the public tunnel
 * (cloudflared) in front of the agent — see scripts/serve-tunneled.sh.
 */
export async function serveAgent(app: Express, opts: ServeOptions): Promise<ServeResult> {
  const selfEndpoint = opts.selfEndpoint ?? `http://localhost:${opts.port}`;

  await new Promise<void>((resolve) => {
    app.listen(opts.port, () => {
      console.log(`[${opts.name}] listening on http://localhost:${opts.port}`);
      console.log(`[${opts.name}] advertising ${selfEndpoint}`);
      if (selfEndpoint.startsWith("http://")) {
        console.warn(
          `[${opts.name}] advertising an http endpoint — paid awal calls need a public HTTPS URL (set SELF_ENDPOINT via a tunnel)`,
        );
      }
      resolve();
    });
  });

  return { selfEndpoint };
}
