import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Agora Payments",
  description: "Live x402 payment feed for Agora",
};

export default function RootLayout({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
