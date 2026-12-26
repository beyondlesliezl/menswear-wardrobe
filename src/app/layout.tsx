import type { Metadata, Viewport } from "next";
import { PasscodeGate } from "@/components/auth/PasscodeGate";
import { BottomTabs } from "@/components/nav/BottomTabs";
import "./globals.css";

export const metadata: Metadata = {
  title: "绅士衣橱 · Menswear Lookbook Studio",
  description: "个人男装数字衣橱与 AI 创意穿搭工作台",
  appleWebApp: {
    capable: true,
    title: "绅士衣橱",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#F7F5F0",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="bg-[#F7F5F0] text-[#1C1B19] antialiased selection:bg-[#8B5E3C]/20">
        <div className="mx-auto min-h-dvh max-w-3xl pb-24 md:pb-12">
          <header className="sticky top-0 z-30 border-b border-[#E5E0D8] bg-[#F7F5F0]/90 backdrop-blur-md">
            <div className="flex items-center justify-between px-4 py-3 md:px-6">
              <div>
                <p className="text-[10px] font-medium tracking-[0.22em] text-[#8B5E3C] uppercase">
                  PERSONAL MENSWEAR ATELIER
                </p>
                <h1 className="font-editorial text-lg font-semibold tracking-tight text-[#1C1B19]">
                  绅士衣橱
                </h1>
              </div>
              <div className="hidden md:block">
                <BottomTabs variant="desktop" />
              </div>
            </div>
          </header>

          <main className="px-4 py-5 md:px-6">
            <PasscodeGate>{children}</PasscodeGate>
          </main>
        </div>

        <div className="md:hidden">
          <BottomTabs variant="mobile" />
        </div>
      </body>
    </html>
  );
}
