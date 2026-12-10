"use client";

import { useState } from "react";
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Layers,
  Loader2,
  Terminal,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PRESETS_COPY } from "@/constants/copy";
import { ApiError } from "@/lib/api-client";
import { exportPresetToDrive, exportPresetToGitHub } from "@/lib/presets-api";
import type { PresetRecord } from "@/types/calculator";

const LAYER_LOCKED_PORTS: Readonly<Record<string, number>> = {
  client: 5000,
  server: 3000,
  ai: 3100,
  desktop: 7000,
  mobile: 8000,
  blockchain: 9000,
};

interface PresetDetailDrawerProps {
  preset: PresetRecord;
  onClose: () => void;
}

export default function PresetDetailDrawer({
  preset,
  onClose,
}: PresetDetailDrawerProps) {
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [exportingTarget, setExportingTarget] = useState<
    "github" | "drive" | null
  >(null);
  const [exportSuccess, setExportSuccess] = useState<{
    label: string;
    url?: string;
  } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const cliCommand = `${PRESETS_COPY.cliPrefix} ${preset.id}`;
  const envContent =
    preset.generatedEnv?.trim() || PRESETS_COPY.detailDrawer.noEnvFallback;
  const layerEntries = Object.entries(preset.selectedLayersJson ?? {});

  const handleCopy = async (text: string, target: "env" | "cli") => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === "env") {
        setCopiedEnv(true);
        setTimeout(() => setCopiedEnv(false), 1800);
      } else {
        setCopiedCli(true);
        setTimeout(() => setCopiedCli(false), 1800);
      }
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const handleDownloadEnv = () => {
    try {
      const blob = new Blob([envContent], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${preset.title.toLowerCase().replace(/[^a-z0-9-_]+/g, "-") || "preset"}.env`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore download errors in headless test environments
    }
  };

  const handleExport = async (target: "github" | "drive") => {
    setExportingTarget(target);
    setExportSuccess(null);
    setExportError(null);
    try {
      const res =
        target === "github"
          ? await exportPresetToGitHub(preset.id)
          : await exportPresetToDrive(preset.id);
      setExportSuccess({
        label:
          res.message ||
          `${PRESETS_COPY.detailDrawer.exportSuccessPrefix} ${target === "github" ? "GitHub" : "Google Drive"}`,
        url: res.url,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setExportError(err.message || PRESETS_COPY.detailDrawer.exportErrorFallback);
      } else {
        setExportError(PRESETS_COPY.detailDrawer.exportErrorFallback);
      }
    } finally {
      setExportingTarget(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={PRESETS_COPY.detailDrawer.title}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <aside className="workbench-drawer-in relative z-10 flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div className="min-w-0">
            <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {preset.scale}
            </p>
            <h2 className="truncate text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {preset.title}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={PRESETS_COPY.detailDrawer.closeAriaLabel}
            className="min-h-11 min-w-11 p-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <Layers className="h-3.5 w-3.5" />
              <span>{PRESETS_COPY.detailDrawer.layersHeading}</span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {layerEntries.map(([layer, value]) => {
                const displayVal = Array.isArray(value)
                  ? value.join(", ")
                  : value;
                const lockedPort = LAYER_LOCKED_PORTS[layer.toLowerCase()];
                return (
                  <div
                    key={layer}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {layer}
                      </p>
                      {lockedPort ? (
                        <span className="rounded border border-zinc-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                          :{lockedPort}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {displayVal}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50">
            <h3 className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
              {PRESETS_COPY.detailDrawer.exportHeading}
            </h3>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {PRESETS_COPY.detailDrawer.exportDescription}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exportingTarget !== null}
                onClick={() => void handleExport("github")}
                className="min-h-11 gap-1.5 text-xs"
              >
                {exportingTarget === "github" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <GitBranch className="h-3.5 w-3.5" />
                )}
                <span>
                  {exportingTarget === "github"
                    ? PRESETS_COPY.detailDrawer.exportingLabel
                    : PRESETS_COPY.detailDrawer.exportGithubLabel}
                </span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exportingTarget !== null}
                onClick={() => void handleExport("drive")}
                className="min-h-11 gap-1.5 text-xs"
              >
                {exportingTarget === "drive" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                <span>
                  {exportingTarget === "drive"
                    ? PRESETS_COPY.detailDrawer.exportingLabel
                    : PRESETS_COPY.detailDrawer.exportDriveLabel}
                </span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleDownloadEnv}
                className="min-h-11 gap-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{PRESETS_COPY.detailDrawer.downloadEnvLabel}</span>
              </Button>
            </div>

            {exportSuccess ? (
              <div
                role="status"
                className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <span>{exportSuccess.label}</span>
                {exportSuccess.url ? (
                  <a
                    href={exportSuccess.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-medium underline"
                  >
                    <span>Mở</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            ) : null}

            {exportError ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                {exportError}
              </p>
            ) : null}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <Terminal className="h-3.5 w-3.5" />
                <span>{PRESETS_COPY.detailDrawer.cliHeading}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopy(cliCommand, "cli")}
                className="min-h-9 gap-1.5 text-xs"
              >
                {copiedCli ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedCli ? PRESETS_COPY.copiedLabel : PRESETS_COPY.copyCliLabel}
                </span>
              </Button>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-950 p-3 font-mono text-xs text-zinc-100 dark:border-zinc-800">
              {cliCommand}
            </pre>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {PRESETS_COPY.detailDrawer.envHeading}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopy(envContent, "env")}
                className="min-h-9 gap-1.5 text-xs"
              >
                {copiedEnv ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedEnv ? PRESETS_COPY.copiedLabel : PRESETS_COPY.copyEnvLabel}
                </span>
              </Button>
            </div>
            <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-zinc-200 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100 dark:border-zinc-800">
              {envContent}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
}
