"use client";

import { useState } from "react";
import { Check, Copy, FileCode2, Terminal } from "lucide-react";
import { formatEnvPreview } from "@/components/calculator/calculator-constants";
import { Button } from "@/components/ui/button";
import { CALCULATOR_COPY } from "@/constants/copy";
import type { EstimateArchitectureResult } from "@/types/calculator";

export interface GeneratedBlueprintPanelProps {
  estimate: EstimateArchitectureResult | null;
}

export function GeneratedBlueprintPanel({
  estimate,
}: GeneratedBlueprintPanelProps) {
  const [copiedCli, setCopiedCli] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  if (!estimate) {
    return null;
  }

  const envBlock = formatEnvPreview(estimate.infrastructureEstimate.envPreview);

  const handleCopy = async (text: string, target: "cli" | "env") => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === "cli") {
        setCopiedCli(true);
        setTimeout(() => setCopiedCli(false), 1800);
      } else {
        setCopiedEnv(true);
        setTimeout(() => setCopiedEnv(false), 1800);
      }
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <section
      aria-label="Khối lệnh CLI và Biến môi trường"
      className="workbench-reveal grid gap-4 lg:grid-cols-2"
    >
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {CALCULATOR_COPY.blueprint.cliHeading}
            </h3>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCopy(estimate.cliCommand, "cli")}
            className="gap-1.5"
          >
            {copiedCli ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy CLI</span>
              </>
            )}
          </Button>
        </div>
        <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-100 dark:border-zinc-800">
          <code>{estimate.cliCommand}</code>
        </pre>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-zinc-700 dark:text-zinc-300" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {CALCULATOR_COPY.blueprint.envHeading}
            </h3>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCopy(envBlock, "env")}
            className="gap-1.5"
          >
            {copiedEnv ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy .env</span>
              </>
            )}
          </Button>
        </div>
        <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-100 dark:border-zinc-800">
          <code>{envBlock}</code>
        </pre>
      </div>
    </section>
  );
}
