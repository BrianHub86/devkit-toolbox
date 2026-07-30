import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DevKit — 开发者工具箱",
  description: "14 个常用开发者工具：JSON、Base64、URL、时间戳、哈希、正则、文本比较等，全部在浏览器本地处理。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
