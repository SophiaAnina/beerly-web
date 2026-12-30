import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./admin.css";

export const metadata: Metadata = {
  title: "Beerly Admin",
  description: "Manage Beerly catalog and bar data.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
