"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LogIn, UserPlus } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";
import { ERROR_PAGES_COPY } from "@/constants/copy";
import { sanitizeRedirectPath } from "@/lib/redirect";

function UnauthorizedContent() {
  const searchParams = useSearchParams();
  const redirectPath = sanitizeRedirectPath(searchParams.get("redirect"));
  const redirectQuery =
    redirectPath !== "/" ? `?redirect=${encodeURIComponent(redirectPath)}` : "";

  return (
    <MinimalShell
      statusCode={ERROR_PAGES_COPY.e401.statusCode}
      title={ERROR_PAGES_COPY.e401.title}
      description={ERROR_PAGES_COPY.e401.description}
      maxWidthClass="max-w-lg"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <Link href={`/login${redirectQuery}`} className="flex-1">
          <Button type="button" className="min-h-11 w-full gap-2">
            <LogIn className="h-4 w-4" />
            <span>Đăng nhập</span>
          </Button>
        </Link>
        <Link href={`/register${redirectQuery}`} className="flex-1">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full gap-2"
          >
            <UserPlus className="h-4 w-4" />
            <span>Đăng ký</span>
          </Button>
        </Link>
      </div>
    </MinimalShell>
  );
}

export default function UnauthorizedPage() {
  return (
    <Suspense
      fallback={
        <MinimalShell
          statusCode={ERROR_PAGES_COPY.e401.statusCode}
          title={ERROR_PAGES_COPY.e401.title}
        >
          <div className="h-24 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        </MinimalShell>
      }
    >
      <UnauthorizedContent />
    </Suspense>
  );
}
