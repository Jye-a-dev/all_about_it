"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calculator,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Pencil,
  Star,
  Terminal,
  X,
} from "lucide-react";
import { Can } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { FRAMEWORK_COPY } from "@/constants/copy";
import { isSafeExternalUrl } from "@/lib/security-guard";
import type { TechStackItem } from "@/types/skills";

export interface FrameworkDetailDrawerProps {
  stack: TechStackItem;
  onClose: () => void;
}

const LAYER_GUIDANCE: Record<
  string,
  { role: string; goodFor: string; avoidWhen: string }
> = {
  client: {
    role: "Xây dựng giao diện người dùng, điều hướng trang và tương tác trực tiếp trên trình duyệt.",
    goodFor: "Dự án cần trải nghiệm web mượt mà, SEO tốt hoặc giao diện giàu tương tác.",
    avoidWhen: "Ứng dụng chỉ chạy dòng lệnh hoặc API thuần không cần giao diện web.",
  },
  server: {
    role: "Xử lý nghiệp vụ cốt lõi, xác thực người dùng, phân quyền và cung cấp API.",
    goodFor: "Mọi hệ thống cần lưu trữ dữ liệu an toàn, kiểm tra đầu vào và bảo vệ tài nguyên.",
    avoidWhen: "Trang tĩnh giới thiệu sản phẩm không có dữ liệu động.",
  },
  ai: {
    role: "Xử lý tìm kiếm ngữ nghĩa, RAG và kết nối mô hình ngôn ngữ lớn.",
    goodFor: "Sản phẩm cần hỏi đáp tài liệu, gợi ý thông minh hoặc phân tích văn bản.",
    avoidWhen: "Đồ án cơ bản chưa có dữ liệu tri thức hoặc không cần tính năng AI.",
  },
  database: {
    role: "Lưu trữ dữ liệu bền vững, đảm bảo tính toàn vẹn và truy vấn có cấu trúc.",
    goodFor: "Hầu hết ứng dụng cần lưu tài khoản, bài viết, đơn hàng hoặc lịch sử.",
    avoidWhen: "Công cụ tính toán cục bộ không cần lưu trữ lâu dài.",
  },
  cache: {
    role: "Tăng tốc độ phản hồi bằng bộ nhớ đệm và quản lý phiên làm việc nhanh.",
    goodFor: "Hệ thống có nhiều lượt đọc lặp lại hoặc cần giới hạn tần suất (rate limit).",
    avoidWhen: "Dự án quy mô Solo / Đồ án môn ít người dùng đồng thời.",
  },
  mobile: {
    role: "Phát triển ứng dụng di động trên iOS và Android.",
    goodFor: "Sản phẩm cần thông báo đẩy, camera hoặc trải nghiệm di động gốc.",
    avoidWhen: "Người dùng chủ yếu thao tác trên màn hình máy tính.",
  },
  desktop: {
    role: "Xây dựng phần mềm cài đặt trực tiếp trên Windows, macOS và Linux.",
    goodFor: "Công cụ làm việc ngoại tuyến hoặc cần truy cập hệ thống tệp cục bộ.",
    avoidWhen: "Ứng dụng ưu tiên chia sẻ nhanh qua liên kết trình duyệt.",
  },
  blockchain: {
    role: "Tương tác hợp đồng thông minh và xác thực dữ liệu phi tập trung.",
    goodFor: "Bài toán cần tính minh bạch bất biến hoặc thanh toán Web3.",
    avoidWhen: "Ứng dụng quản lý nội bộ thông thường (dùng CSDL truyền thống sẽ nhanh hơn).",
  },
};

export default function FrameworkDetailDrawer({
  stack,
  onClose,
}: FrameworkDetailDrawerProps) {
  const [copiedCli, setCopiedCli] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const layerKey = stack.layer.toLowerCase();
  const fallbackGuidance = LAYER_GUIDANCE[layerKey] ?? {
    role: "Thành phần công nghệ chuyên biệt trong kiến trúc hệ thống nhiều tầng.",
    goodFor: "Dự án cần chuẩn hóa cấu trúc ngay từ đầu.",
    avoidWhen: "Hệ thống chưa phát sinh nhu cầu ở tầng này.",
  };
  const guidance = {
    role: stack.architectureOverview?.trim() || fallbackGuidance.role,
    goodFor: stack.whenToUse?.trim() || fallbackGuidance.goodFor,
    avoidWhen: stack.whenToAvoid?.trim() || fallbackGuidance.avoidWhen,
  };

  const cliCommand = `npx allaboutit add ${stack.slug}`;
  const safeRepoUrl =
    stack.repoUrl && isSafeExternalUrl(stack.repoUrl) ? stack.repoUrl : null;

  const handleCopyCli = async () => {
    try {
      await navigator.clipboard.writeText(cliCommand);
      setCopiedCli(true);
      window.setTimeout(() => setCopiedCli(false), 1800);
    } catch {
      setCopiedCli(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="framework-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="workbench-drawer-in flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                <Layers className="h-3 w-3" />
                {stack.layer}
              </span>
              {stack.language ? (
                <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                  {stack.language}
                </span>
              ) : null}
            </div>
            <h2
              id="framework-drawer-title"
              className="mt-2 truncate text-xl font-bold text-zinc-950 dark:text-zinc-50"
            >
              {stack.name}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {stack.slug}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={FRAMEWORK_COPY.drawer.closeAriaLabel}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex-1 space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {FRAMEWORK_COPY.starsLabel}
              </p>
              <p className="mt-1 flex items-center gap-1 font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                <Star className="h-3.5 w-3.5 text-amber-500" />
                {stack.ratingScore.toLocaleString("en-US")}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {FRAMEWORK_COPY.portLabel}
              </p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {stack.defaultPort ?? "Auto"}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:col-span-1 dark:border-zinc-800 dark:bg-zinc-900/60">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {FRAMEWORK_COPY.templateLabel}
              </p>
              <p className="mt-1 truncate font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {stack.archType ?? "Modular"}
              </p>
            </div>
          </div>

          <section className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {FRAMEWORK_COPY.drawer.overviewHeading}
              </h3>
              <Can permission="admin:access">
                <Link
                  href={`/admin/stacks?stack=${encodeURIComponent(stack.slug)}`}
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-8 gap-1.5 text-xs"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Biên tập chi tiết tại Admin (/admin/stacks)</span>
                  </Button>
                </Link>
              </Can>
            </div>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {guidance.role}
            </p>
            {stack.scaleTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {stack.scaleTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <h3 className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                {FRAMEWORK_COPY.drawer.whenToUseHeading}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-emerald-800 dark:text-emerald-300">
                {guidance.goodFor}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
              <h3 className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                {FRAMEWORK_COPY.drawer.whenNotToUseHeading}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                {guidance.avoidWhen}
              </p>
            </div>
          </div>

          {stack.detailNotes?.trim() ? (
            <section className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Lưu ý kỹ thuật bổ sung
              </h3>
              <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {stack.detailNotes}
              </p>
            </section>
          ) : null}

          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {FRAMEWORK_COPY.drawer.cliHeading}
            </h3>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex min-w-0 items-center gap-2 font-mono text-xs text-zinc-800 dark:text-zinc-200">
                <Terminal className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span className="truncate">{cliCommand}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyCli()}
                className="min-h-11 shrink-0 gap-1.5"
              >
                {copiedCli ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{FRAMEWORK_COPY.drawer.copiedLabel}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{FRAMEWORK_COPY.drawer.copyCliLabel}</span>
                  </>
                )}
              </Button>
            </div>
          </section>
        </div>

        <div className="mt-6 space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Link
              href={`/calculator?stack=${encodeURIComponent(stack.slug)}`}
              className="flex-1"
            >
              <Button className="min-h-11 w-full gap-2">
                <Calculator className="h-4 w-4" />
                <span>{FRAMEWORK_COPY.drawer.openCalculatorCta}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>

            {safeRepoUrl ? (
              <a
                href={safeRepoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="sm:w-auto"
              >
                <Button variant="outline" className="min-h-11 w-full gap-2">
                  <ExternalLink className="h-4 w-4" />
                  <span>{FRAMEWORK_COPY.drawer.viewRepoLabel}</span>
                </Button>
              </a>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  );
}
