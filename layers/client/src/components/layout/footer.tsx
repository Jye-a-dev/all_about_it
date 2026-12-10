"use client";

import Link from "next/link";
import { Layers } from "lucide-react";
import { APP_COPY } from "@/constants/copy";
import { useAuth } from "@/providers/auth-provider";

export function Footer() {
  const { isAuthenticated } = useAuth();

  return (
    <footer className="border-t border-zinc-200 bg-zinc-50/50 py-10 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:grid-cols-3 sm:px-6">
        <div className="space-y-2.5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded border border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900">
              <Layers className="h-3.5 w-3.5 text-zinc-800 dark:text-zinc-200" />
            </span>
            <span>{APP_COPY.brandName}</span>
          </Link>
          <p className="max-w-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            {APP_COPY.footer.tagline}
          </p>
        </div>

        <nav aria-label={APP_COPY.footer.exploreHeading} className="space-y-2">
          <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
            {APP_COPY.footer.exploreHeading}
          </p>
          <ul className="space-y-1">
            <li>
              <Link
                href="/"
                className="inline-flex min-h-9 items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                {APP_COPY.footer.links.architecture}
              </Link>
            </li>
            <li>
              <Link
                href="/learn/skill-tree"
                className="inline-flex min-h-9 items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                {APP_COPY.footer.links.skillTree}
              </Link>
            </li>
            <li>
              <Link
                href="/calculator"
                className="inline-flex min-h-9 items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                {APP_COPY.footer.links.calculator}
              </Link>
            </li>
            {isAuthenticated ? (
              <li>
                <Link
                  href="/presets"
                  className="inline-flex min-h-9 items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  {APP_COPY.footer.links.presets}
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>

        <div className="space-y-2">
          <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
            {APP_COPY.footer.resourcesHeading}
          </p>
          <ul className="space-y-1">
            <li>
              <Link
                href="/learn/skill-tree"
                className="inline-flex min-h-9 items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                {APP_COPY.footer.links.guide}
              </Link>
            </li>
            <li>
              <a
                href="https://github.com/allaboutit"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                {APP_COPY.footer.links.github}
              </a>
            </li>
          </ul>
          <p className="pt-2 text-zinc-500 dark:text-zinc-500">
            &copy; {new Date().getFullYear()} {APP_COPY.brandName}
          </p>
        </div>
      </div>
    </footer>
  );
}
