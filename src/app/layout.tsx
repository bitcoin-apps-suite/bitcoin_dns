import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import '../mobile/mobile-bwallet.css';
import MobileShellInit from '../mobile/MobileShellInit';
import AppShell from '../mobile/AppShell';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Bitcoin DNS",
  description: "Decentralized Domain Name System on Bitcoin SV blockchain",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <MobileShellInit />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
