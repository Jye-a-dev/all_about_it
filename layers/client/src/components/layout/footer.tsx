import Link from "next/link";
import { APP_COPY } from "@/constants/copy";

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 bg-white py-6 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            {APP_COPY.brandName}
          </span>
          <span className="text-zinc-500 dark:text-zinc-400">
            {APP_COPY.footer.tagline}
          </span>
          <span className="hidden font-mono text-[11px] text-zinc-400 lg:inline dark:text-zinc-500">
            &bull; {APP_COPY.footer.topologyNote}
          </span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-4"
        >
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            {APP_COPY.footer.links.architecture}
          </Link>
          <Link
            href="/learn/skill-tree"
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            {APP_COPY.footer.links.skillTree}
          </Link>
          <Link
            href="/calculator"
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            {APP_COPY.footer.links.calculator}
          </Link>
          <span className="text-zinc-400 dark:text-zinc-500">
            &copy; {new Date().getFullYear()} {APP_COPY.brandName}
          </span>
        </nav>
      </div>
    </footer>
  );
}
