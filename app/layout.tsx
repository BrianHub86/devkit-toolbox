import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DevKit — 开发者工具箱",
  description: "30 个常用开发者工具，覆盖 JSON、格式转换、编码、时间、文本、Android 资源等场景；数据全部在浏览器本地处理。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
