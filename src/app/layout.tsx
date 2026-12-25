import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "میت‌لایت | تماس ویدیویی گروهی",
  description: "نمونه اولیه یک سرویس تماس ویدیویی چندنفره شبیه Google Meet با WebRTC",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="bg-white text-slate-900 antialiased">{children}</body>
    </html>
  );
}
