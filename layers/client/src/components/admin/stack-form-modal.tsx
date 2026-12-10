"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ADMIN_COPY } from "@/constants/copy";
import type {
  CreateTechStackRequest,
  TemplateStatus,
  UpdateTechStackRequest,
} from "@/types/admin";
import type { TechStackItem } from "@/types/skills";

const STACK_LAYERS = [
  "client",
  "server",
  "ai",
  "mobile",
  "desktop",
  "blockchain",
  "game",
  "cli",
  "extension",
  "iot",
  "devops",
] as const;

const TEMPLATE_STATUSES: readonly TemplateStatus[] = [
  "APPROVED",
  "PENDING_REVIEW",
  "ARCHIVED",
];

const FORBIDDEN_INTERNAL_PORTS = new Set<number>([5432, 6379]);

const LAYER_LOCKED_PORTS: Readonly<Record<string, number>> = {
  client: 5000,
  server: 3000,
  ai: 3100,
  desktop: 7000,
  mobile: 8000,
  blockchain: 9000,
};

interface StackFormModalProps {
  stack: TechStackItem | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (
    payload: CreateTechStackRequest | UpdateTechStackRequest,
    id?: string
  ) => Promise<void>;
}

export default function StackFormModal({
  stack,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: StackFormModalProps) {
  const isEdit = Boolean(stack);
  const [name, setName] = useState(stack?.name ?? "");
  const [slug, setSlug] = useState(stack?.slug ?? "");
  const [layer, setLayer] = useState(stack?.layer ?? "client");
  const [language, setLanguage] = useState(stack?.language ?? "");
  const [defaultPort, setDefaultPort] = useState(
    stack?.defaultPort != null ? String(stack.defaultPort) : ""
  );
  const [repoUrl, setRepoUrl] = useState(stack?.repoUrl ?? "");
  const [status, setStatus] = useState<TemplateStatus>(
    (TEMPLATE_STATUSES.includes(stack?.status as TemplateStatus)
      ? stack?.status
      : "APPROVED") as TemplateStatus
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedPort = defaultPort.trim();
    const parsedPort =
      trimmedPort.length > 0 ? Number.parseInt(trimmedPort, 10) : null;

    if (parsedPort !== null && Number.isFinite(parsedPort)) {
      if (FORBIDDEN_INTERNAL_PORTS.has(parsedPort)) {
        setLocalError(ADMIN_COPY.stacks.modal.forbiddenPortError);
        return;
      }
      const lockedPort = LAYER_LOCKED_PORTS[layer];
      if (lockedPort !== undefined && parsedPort !== lockedPort) {
        setLocalError(
          `${ADMIN_COPY.stacks.modal.layerPortMismatchError} (${layer}: :${lockedPort}).`
        );
        return;
      }
    }

    setLocalError(null);
    const payload: CreateTechStackRequest = {
      name: name.trim(),
      layer,
      slug: slug.trim() || undefined,
      language: language.trim() || undefined,
      repoUrl: repoUrl.trim() || undefined,
      defaultPort: Number.isFinite(parsedPort) ? parsedPort : null,
      status,
    };

    await onSubmit(payload, stack?.id);
  };

  const displayError = localError || errorMessage;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={
        isEdit ? ADMIN_COPY.stacks.modal.editTitle : ADMIN_COPY.stacks.modal.createTitle
      }
    >
      <div className="workbench-panel-in w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {isEdit
              ? ADMIN_COPY.stacks.modal.editTitle
              : ADMIN_COPY.stacks.modal.createTitle}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={ADMIN_COPY.stacks.modal.closeAriaLabel}
            className="min-h-[44px] min-w-[44px] p-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="stack-name"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {ADMIN_COPY.stacks.modal.nameLabel}
              </label>
              <Input
                id="stack-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={ADMIN_COPY.stacks.modal.namePlaceholder}
                required
              />
            </div>

            <div>
              <label
                htmlFor="stack-slug"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {ADMIN_COPY.stacks.modal.slugLabel}
              </label>
              <Input
                id="stack-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder={ADMIN_COPY.stacks.modal.slugPlaceholder}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="stack-layer"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {ADMIN_COPY.stacks.modal.layerLabel}
              </label>
              <select
                id="stack-layer"
                value={layer}
                onChange={(e) => setLayer(e.target.value)}
                className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {STACK_LAYERS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="stack-language"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {ADMIN_COPY.stacks.modal.languageLabel}
              </label>
              <Input
                id="stack-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder={ADMIN_COPY.stacks.modal.languagePlaceholder}
              />
            </div>

            <div>
              <label
                htmlFor="stack-port"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {ADMIN_COPY.stacks.modal.portLabel}
              </label>
              <Input
                id="stack-port"
                type="number"
                value={defaultPort}
                onChange={(e) => setDefaultPort(e.target.value)}
                placeholder={ADMIN_COPY.stacks.modal.portPlaceholder}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="stack-repo"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {ADMIN_COPY.stacks.modal.repoUrlLabel}
              </label>
              <Input
                id="stack-repo"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder={ADMIN_COPY.stacks.modal.repoUrlPlaceholder}
              />
            </div>

            <div>
              <label
                htmlFor="stack-status"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                {ADMIN_COPY.stacks.modal.statusLabel}
              </label>
              <select
                id="stack-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TemplateStatus)}
                className="h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {TEMPLATE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {displayError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
            >
              {displayError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px]"
            >
              {ADMIN_COPY.common.cancelLabel}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px]"
            >
              {isSubmitting
                ? ADMIN_COPY.stacks.modal.submitting
                : isEdit
                  ? ADMIN_COPY.stacks.modal.submitEdit
                  : ADMIN_COPY.stacks.modal.submitCreate}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
