import type { Metadata } from "next";
import { DevToolsGuard } from "@/components/security/devtools-guard";
import { APP_COPY } from "@/constants/copy";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/QueryProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: APP_COPY.metadata.title,
  description: APP_COPY.metadata.description,
  icons: {
    icon: [
      { url: "/images/AllAboutIT-Logo.png", type: "image/png" },
      { url: "/icon.png", type: "image/png" },
    ],
    shortcut: ["/images/AllAboutIT-Logo.png"],
    apple: [{ url: "/images/AllAboutIT-Logo.png", type: "image/png" }],
  },
  openGraph: {
    title: APP_COPY.metadata.title,
    description: APP_COPY.metadata.description,
    images: [
      {
        url: "/images/AllAboutIT-Logo.png",
        width: 2720,
        height: 1530,
        alt: APP_COPY.brandName,
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="h-full antialiased" suppressHydrationWarning>
      <body className="flex min-h-full flex-col bg-zinc-50 text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
        <QueryProvider>
          <AuthProvider>
            <DevToolsGuard>{children}</DevToolsGuard>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
