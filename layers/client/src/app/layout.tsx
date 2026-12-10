import type { Metadata } from "next";
import dynamic from "next/dynamic";
import { DevToolsGuard } from "@/components/security/devtools-guard";
import { APP_COPY } from "@/constants/copy";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/QueryProvider";
import "./globals.css";

const AuthModal = dynamic(() =>
  import("@/components/auth/auth-modal").then((mod) => mod.AuthModal)
);

export const metadata: Metadata = {
  title: APP_COPY.metadata.title,
  description: APP_COPY.metadata.description,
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
            <DevToolsGuard>
              {children}
              <AuthModal />
            </DevToolsGuard>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
