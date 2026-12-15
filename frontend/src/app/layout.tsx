import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GoPratle — Proposal-Based Booking & Reassignment Console',
  description:
    'Event requirement booking dashboard with backend-enforced cancel & reassign guardrails and immutable audit trail.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
