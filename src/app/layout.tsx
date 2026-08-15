import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "highlight.js/styles/github-dark.css";
import { I18nProvider } from "@/components/providers/i18n-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChatGPT Content Browser",
  description: "Browse ChatGPT HTML responses as documents.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}
