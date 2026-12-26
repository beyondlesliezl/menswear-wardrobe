"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusCircle, Shirt, Sparkles, User } from "lucide-react";

const TABS = [
  { href: "/", label: "搭配", icon: Sparkles },
  { href: "/wardrobe", label: "衣橱", icon: Shirt },
  { href: "/add", label: "录入", icon: PlusCircle },
  { href: "/profile", label: "档案", icon: User },
] as const;

export function BottomTabs({ variant }: { variant: "mobile" | "desktop" }) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  if (variant === "desktop") {
    return (
      <nav className="flex items-center gap-1" aria-label="主导航">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                active
                  ? "bg-[#1C1B19] text-[#F7F5F0]"
                  : "text-[#6E6961] hover:bg-[#E5E0D8]/60 hover:text-[#1C1B19]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label="底部导航"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E0D8] bg-[#FFFFFF]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-3xl grid-cols-4">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition ${
                active ? "text-[#1C1B19]" : "text-[#6E6961]"
              }`}
            >
              <Icon
                className={`h-5 w-5 ${active ? "stroke-[2.2] text-[#8B5E3C]" : "stroke-[1.7]"}`}
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
