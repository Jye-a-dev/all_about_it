import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ERROR_PAGES_COPY } from "@/constants/copy";

export default function NotFound() {
  return (
    <div className="workbench-reveal flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
        <FileQuestion className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
        {ERROR_PAGES_COPY.e404.title}
      </h1>
      <p className="mt-2 max-w-sm text-sm text-zinc-600 dark:text-zinc-400">
        {ERROR_PAGES_COPY.e404.description}
      </p>
      <Link href="/" className="mt-6">
        <Button size="sm" className="min-h-[44px]">
          {ERROR_PAGES_COPY.e404.backHomeLabel}
        </Button>
      </Link>
    </div>
  );
}
