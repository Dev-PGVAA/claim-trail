"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArchiveIcon,
  GraphIcon,
  PlusCircleIcon,
} from "@phosphor-icons/react";
import { LanguageSwitch, useLanguage } from "./i18n";

type IconName = "research" | "plus" | "archive";

function Icon({ name }: { name: IconName }) {
  const icons: Record<IconName, React.ComponentType<{ size?: number; weight?: "regular" | "bold" }>> = {
    research: GraphIcon,
    plus: PlusCircleIcon,
    archive: ArchiveIcon,
  };
  const NavIcon = icons[name];
  return <NavIcon size={19} weight="regular"/>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const items = [
    { href: "/", label: t("research"), icon: "research" as const, active: pathname === "/" || pathname === "/evaluation" || pathname === "/paper" },
    { href: "/analyze", label: t("newAnalysis"), icon: "plus" as const, active: pathname === "/analyze" },
    { href: "/analyses", label: t("savedAnalyses"), icon: "archive" as const, active: pathname.startsWith("/analyses") || pathname.startsWith("/graphs") },
  ];
  return <div className="site-shell">
    <header className="site-header">
      <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true"><span/><span/><span/></span><span><strong>{t("productTitle")}</strong><small>{t("productSubtitle")}</small></span></Link>
      <nav className="site-nav" aria-label={t("primaryNavigation")}>{items.map((item) => <Link key={item.href} href={item.href} className={item.active ? "active" : ""} aria-current={item.active ? "page" : undefined}><Icon name={item.icon}/><span>{item.label}</span></Link>)}</nav>
      <LanguageSwitch/>
    </header>
    <main className="page-stage">{children}</main>
    <footer className="site-footer"><div><strong>{t("boundaryTitle")}</strong><p>{t("boundaryText")}</p></div><span>{t("productTitle")} · 2026</span></footer>
    <nav className="mobile-nav" aria-label={t("primaryNavigation")}>{items.map((item) => <Link key={item.href} href={item.href} className={item.active ? "active" : ""} aria-current={item.active ? "page" : undefined}><Icon name={item.icon}/><span>{item.label}</span></Link>)}</nav>
  </div>;
}
