import type { Metadata } from "next";
import "@fontsource-variable/ibm-plex-sans";
import "@fontsource-variable/source-serif-4";
import { AppShell } from "@/components/app-shell";
import { LanguageProvider } from "@/components/i18n";
import "./styles.css";

export const metadata: Metadata = { title: "Claim Trail", description: "An auditable workspace for claim evidence and provenance." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="ru" data-scroll-behavior="smooth"><body><LanguageProvider><AppShell>{children}</AppShell></LanguageProvider></body></html>; }
