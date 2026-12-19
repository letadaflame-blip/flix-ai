import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "FLIX AI — Build GitHub Workflows With AI",
    template: "%s | FLIX AI",
  },
  description:
    "Connect GitHub, describe your automation, and build safer GitHub Actions workflows with FLIX AI.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
