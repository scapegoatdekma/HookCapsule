import type { Metadata } from "next";
import "./globals.scss";
import { AppChrome } from "./preferences";

export const metadata: Metadata = { title: "HookCapsule — safe webhook replay", description: "Capture a webhook failure, redact secrets and turn it into a repeatable test." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru" suppressHydrationWarning><body><AppChrome>{children}</AppChrome></body></html>;
}
