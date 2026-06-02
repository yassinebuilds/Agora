"use client";

import { useEffect, useMemo, useState } from "react";

type ConnectionState = "connecting" | "live" | "offline";

interface PaymentEvent {
  leg: string;
  payer: string;
  payee: string;
  amountUSDC: number;
  txHash?: string;
  network: string;
  at: string;
}

function basescanTx(txHash: string, network: string): string {
  const base =
    network === "eip155:8453" ? "https://basescan.org" : "https://sepolia.basescan.org";
  return `${base}/tx/${txHash}`;
}

export default function Dashboard(): JSX.Element {
  const [events, setEvents] = useState<PaymentEvent[]>([]);
  const [connection, setConnection] = useState<ConnectionState>("connecting");

  useEffect(() => {
    const source = new EventSource("/api/events/stream");
    source.onopen = () => setConnection("live");
    source.onerror = () => setConnection("offline");
    source.onmessage = (message) => {
      const event = JSON.parse(message.data) as PaymentEvent;
      setEvents((current) => [event, ...current].slice(0, 50));
    };
    return () => source.close();
  }, []);

  const total = useMemo(
    () => events.reduce((sum, event) => sum + event.amountUSDC, 0),
    [events],
  );

  const latestNetwork = events[0]?.network ?? "eip155:84532";

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Agora</p>
          <h1>Payment Feed</h1>
        </div>
        <div className={`status ${connection}`}>
          <span aria-hidden="true" />
          {connection}
        </div>
      </header>

      <section className="metrics" aria-label="Payment totals">
        <div>
          <p>Events</p>
          <strong>{events.length}</strong>
        </div>
        <div>
          <p>Total USDC</p>
          <strong>{total.toFixed(2)}</strong>
        </div>
        <div>
          <p>Network</p>
          <strong>{latestNetwork}</strong>
        </div>
      </section>

      <section className="feed" aria-label="Payment events">
        <div className="feedHead">
          <span>Leg</span>
          <span>Payer</span>
          <span>Payee</span>
          <span>Amount</span>
          <span>Settlement</span>
        </div>
        {events.length === 0 ? (
          <div className="empty">
            <strong>No payments yet</strong>
            <span>Run the buyer after registry, researcher, and writer are registered.</span>
          </div>
        ) : (
          events.map((event, index) => (
            <article className="row" key={`${event.at}-${event.leg}-${index}`}>
              <div>
                <strong>{event.leg}</strong>
                <time dateTime={event.at}>{new Date(event.at).toLocaleTimeString()}</time>
              </div>
              <code>{event.payer}</code>
              <code>{event.payee}</code>
              <span>{event.amountUSDC.toFixed(2)} USDC</span>
              {event.txHash ? (
                <a href={basescanTx(event.txHash, event.network)} target="_blank" rel="noreferrer">
                  Basescan
                </a>
              ) : (
                <span className="pending">pending</span>
              )}
            </article>
          ))
        )}
      </section>
    </main>
  );
}
