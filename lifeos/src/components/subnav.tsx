"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

/** Navegação horizontal por seções de um módulo (chips roláveis). */
export function SubNav({ tabs, label }: { tabs: [string, string][]; label: string }) {
  const path = usePathname();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [path]);
  return (
    <nav ref={ref} className="no-print no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4" aria-label={label}>
      {tabs.map(([href, text]) => (
        <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm transition", path === href ? "bg-fg text-bg" : "bg-subtle text-muted hover:text-fg")}>
          {text}
        </Link>
      ))}
    </nav>
  );
}
