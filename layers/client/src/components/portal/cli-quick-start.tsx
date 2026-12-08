"use client";

import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CliCommandItem {
  id: string;
  command: string;
  description: string;
}

const CLI_COMMANDS: readonly CliCommandItem[] = [
  {
    id: "init",
    command: "npx allaboutit init",
    description:
      "Khởi tạo cấu trúc dự án đa tầng, Caddyfile, docker-compose và AGENTS.md.",
  },
  {
    id: "doctor",
    command: "npx allaboutit doctor",
    description:
      "Kiểm tra cổng khóa cứng, guardrail biến môi trường và tính toàn vẹn workspace.",
  },
];

export function CliQuickStart() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (item: CliCommandItem) => {
    try {
      await navigator.clipboard.writeText(item.command);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 2000);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <section
      aria-labelledby="cli-quickstart-heading"
      className="mx-auto max-w-6xl px-4 pb-16 sm:px-6"
    >
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <Terminal className="h-4 w-4" />
          <h2 id="cli-quickstart-heading">Quick Start CLI</h2>
        </div>
        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
          Chạy trực tiếp trên terminal cục bộ để khởi tạo và kiểm tra hợp đồng
          cổng hệ thống.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {CLI_COMMANDS.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/70"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      $ {item.command}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopy(item)}
                      aria-label={`Copy ${item.command}`}
                      className="min-h-11 min-w-11 shrink-0 gap-1.5 px-3"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
