import type { Metadata } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/ibm-plex-sans";
import "@fontsource-variable/source-serif-4";
import { AppShell } from "@/components/app-shell";
import { LanguageProvider, type Language } from "@/components/i18n";
import "./styles.css";

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const saved = cookieStore.get("claim-trail-language")?.value;
  const ru = saved !== "en";
  return {
    title: ru ? "Claim Trail — От утверждения к первоисточнику" : "Claim Trail — Evidence, with a route back",
    description: ru
      ? "Проверяемая рабочая среда для трассировки утверждений до первоисточников и точных цитат."
      : "An auditable workspace for claim evidence and provenance.",
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const saved = cookieStore.get("claim-trail-language")?.value;
  const initialLanguage: Language = saved === "en" ? "en" : "ru";
  return (
    <html lang={initialLanguage} data-scroll-behavior="smooth">
      <body>
        <LanguageProvider initialLanguage={initialLanguage}>
          <AppShell>{children}</AppShell>
        </LanguageProvider>
      </body>
    </html>
  );
}
