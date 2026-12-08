export function Footer() {
  return (
    <footer className="border-t border-zinc-200 bg-white py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
        <span>AllAboutIT Web Portal &copy; {new Date().getFullYear()}</span>
        <span>7-Layer Architecture &bull; Port 5000</span>
      </div>
    </footer>
  );
}
