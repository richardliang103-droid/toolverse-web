import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { RecentToolTracker } from "@/components/personal/recent-tool-tracker";
import { ServiceWorkerRegister } from "@/components/sw-register";
import "./globals.css";
import "./interface.css";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f1e8" },
    { media: "(prefers-color-scheme: dark)", color: "#10151f" },
  ],
};

// 在任何內容繪製前套用主題（記住的選擇優先，否則跟隨系統），避免深色使用者看到白色閃爍。
const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("toolverse:theme");var t=s==="dark"||s==="light"?s:(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme="light";}})();`;

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const isLoopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (isLoopback ? "http" : "https");
  const base = new URL(`${protocol}://${host}`);
  const image = new URL("/og.png", base).toString();

  return {
    metadataBase: base,
    title: { default: "ToolVerse｜網頁工具", template: "%s｜ToolVerse" },
    description: "免登入的網頁工具箱：圖表、抽獎與分組、圖片與 PDF 處理、計時與文字工具。",
    manifest: "/manifest.webmanifest?v=2",
    appleWebApp: { capable: true, statusBarStyle: "default", title: "ToolVerse" },
    icons: {
      icon: [
        { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
        { url: "/favicon.png?v=2", type: "image/png", sizes: "64x64" },
        { url: "/favicon.svg?v=2", type: "image/svg+xml", sizes: "any" },
      ],
      apple: { url: "/apple-touch-icon.png?v=2", type: "image/png", sizes: "180x180" },
    },
    // 不寫死 openGraph/twitter 的 title 與 description：留空時 Next 會回退到各頁自己的
    // title（含「%s｜ToolVerse」模板）與 description，讓每個工具分享時顯示自己的名稱。
    openGraph: { type: "website", locale: "zh_TW", siteName: "ToolVerse", images: [{ url: image, width: 1200, height: 630, alt: "ToolVerse 工具目錄" }] },
    twitter: { card: "summary_large_image", images: [image] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <ServiceWorkerRegister />
        <RecentToolTracker />
        {children}
      </body>
    </html>
  );
}
