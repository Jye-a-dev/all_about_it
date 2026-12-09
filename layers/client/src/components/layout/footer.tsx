import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 bg-white py-6 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            AllAboutIT
          </span>
          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            Gateway :80/443 · Web :5000 · API :3000
          </span>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
          <Link
            href="/"
            className="min-h-8 inline-flex items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            Kiến trúc
          </Link>
          <Link
            href="/learn/skill-tree"
            className="min-h-8 inline-flex items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            Skill Tree
          </Link>
          <Link
            href="/calculator"
            className="min-h-8 inline-flex items-center transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            Calculator
          </Link>
          <span className="text-zinc-400 dark:text-zinc-500">
            &copy; {new Date().getFullYear()} AllAboutIT
          </span>
        </nav>
      </div>
    </footer>
  );
}
