"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, List } from "lucide-react";

interface HeadingItem {
  id: string;
  level: 1 | 2 | 3 | 4;
  text: string;
}

type BlockNode =
  | { type: "heading"; level: 1 | 2 | 3 | 4; id: string; text: string }
  | { type: "code"; language: string; content: string }
  | { type: "blockquote"; lines: string[] }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "hr" }
  | { type: "paragraph"; lines: string[] };

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function isSafeHref(rawUrl: string): boolean {
  const trimmed = rawUrl.trim().toLowerCase();
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) {
    return true;
  }
  return trimmed.startsWith("https://") || trimmed.startsWith("http://");
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[([^\]]+)\]\(([^)\s]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.85em] text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-zinc-950 dark:text-zinc-50">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (match[2] !== undefined && match[3] !== undefined) {
      const label = match[2];
      const href = match[3];
      if (isSafeHref(href)) {
        const isExternal = href.startsWith("http://") || href.startsWith("https://");
        nodes.push(
          <a
            key={key}
            href={href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            className="font-medium text-blue-600 underline decoration-blue-300 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:decoration-blue-700 dark:hover:text-blue-300"
          >
            {label}
          </a>
        );
      } else {
        nodes.push(label);
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = parseTableRow(trimmed);
  return (
    cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell))
  );
}

function parseMarkdownBlocks(markdown: string): {
  blocks: BlockNode[];
  headings: HeadingItem[];
} {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  const headings: HeadingItem[] = [];
  const usedIds = new Map<string, number>();

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", language, content: codeLines.join("\n") });
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]!.length as 1 | 2 | 3 | 4;
      const text = headingMatch[2]!.trim();
      const baseId = slugifyHeading(text) || `section-${headings.length + 1}`;
      const count = usedIds.get(baseId) ?? 0;
      usedIds.set(baseId, count + 1);
      const id = count > 0 ? `${baseId}-${count}` : baseId;
      headings.push({ id, level, text });
      blocks.push({ type: "heading", level, id, text });
      i += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1] ?? "")
    ) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").trim().includes("|")) {
        rows.push(parseTableRow(lines[i] ?? ""));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed);
      const items: string[] = [];
      while (i < lines.length) {
        const current = (lines[i] ?? "").trim();
        const isOrdered = /^\d+\.\s+/.test(current);
        const isUnordered = /^[-*+]\s+/.test(current);
        if (ordered ? !isOrdered : !isUnordered) break;
        items.push(current.replace(ordered ? /^\d+\.\s+/ : /^[-*+]\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? "";
      const currentTrimmed = current.trim();
      if (
        currentTrimmed.length === 0 ||
        currentTrimmed.startsWith("```") ||
        /^(#{1,4})\s+/.test(currentTrimmed) ||
        currentTrimmed.startsWith(">") ||
        /^[-*+]\s+/.test(currentTrimmed) ||
        /^\d+\.\s+/.test(currentTrimmed) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(currentTrimmed)
      ) {
        break;
      }
      paragraphLines.push(currentTrimmed);
      i += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paragraphLines });
    } else {
      i += 1;
    }
  }

  return { blocks, headings };
}

function CodeBlock({
  language,
  content,
}: {
  language: string;
  content: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 text-zinc-100 dark:border-zinc-800">
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs text-zinc-400">
        <span className="font-mono uppercase tracking-wider">{language}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Copy code"
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
        <code>{content}</code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({ content }: { content: string }) {
  const { blocks, headings } = parseMarkdownBlocks(content || "");

  if (blocks.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Chưa có nội dung tài liệu cho node kỹ năng này.
      </p>
    );
  }

  return (
    <div className="space-y-4 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
      {headings.length >= 3 ? (
        <nav
          aria-label="Mục lục nhanh"
          className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60"
        >
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <List className="h-3.5 w-3.5" />
            <span>Mục lục nhanh</span>
          </div>
          <ul className="space-y-1">
            {headings.map((heading) => (
              <li
                key={heading.id}
                style={{ paddingLeft: `${(heading.level - 1) * 12}px` }}
              >
                <a
                  href={`#${heading.id}`}
                  className="text-xs text-zinc-600 hover:text-zinc-950 hover:underline dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  {heading.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {blocks.map((block, index) => {
        const key = `md-block-${index}`;
        switch (block.type) {
          case "heading": {
            const cls =
              block.level === 1
                ? "mt-6 text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
                : block.level === 2
                  ? "mt-5 border-b border-zinc-200 pb-1.5 text-lg font-semibold text-zinc-900 dark:border-zinc-800 dark:text-zinc-100"
                  : block.level === 3
                    ? "mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100"
                    : "mt-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200";
            return (
              <h2 key={key} id={block.id} className={cls}>
                {renderInlineMarkdown(block.text, key)}
              </h2>
            );
          }
          case "code":
            return (
              <CodeBlock
                key={key}
                language={block.language}
                content={block.content}
              />
            );
          case "blockquote":
            return (
              <blockquote
                key={key}
                className="border-l-4 border-zinc-300 bg-zinc-50 px-4 py-2.5 text-zinc-700 italic dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-300"
              >
                {block.lines.map((line, lineIdx) => (
                  <p key={`${key}-q-${lineIdx}`}>
                    {renderInlineMarkdown(line, `${key}-q-${lineIdx}`)}
                  </p>
                ))}
              </blockquote>
            );
          case "list":
            if (block.ordered) {
              return (
                <ol key={key} className="list-decimal space-y-1.5 pl-5">
                  {block.items.map((item, itemIdx) => (
                    <li key={`${key}-li-${itemIdx}`}>
                      {renderInlineMarkdown(item, `${key}-li-${itemIdx}`)}
                    </li>
                  ))}
                </ol>
              );
            }
            return (
              <ul key={key} className="list-disc space-y-1.5 pl-5">
                {block.items.map((item, itemIdx) => (
                  <li key={`${key}-li-${itemIdx}`}>
                    {renderInlineMarkdown(item, `${key}-li-${itemIdx}`)}
                  </li>
                ))}
              </ul>
            );
          case "table":
            return (
              <div
                key={key}
                className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800"
              >
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-zinc-100 text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                    <tr>
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={`${key}-th-${hIdx}`}
                          className="border-b border-zinc-200 px-3 py-2 font-semibold dark:border-zinc-800"
                        >
                          {renderInlineMarkdown(header, `${key}-th-${hIdx}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={`${key}-tr-${rIdx}`}
                        className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-800/70"
                      >
                        {row.map((cell, cIdx) => (
                          <td key={`${key}-td-${rIdx}-${cIdx}`} className="px-3 py-2">
                            {renderInlineMarkdown(cell, `${key}-td-${rIdx}-${cIdx}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "hr":
            return (
              <hr
                key={key}
                className="my-4 border-zinc-200 dark:border-zinc-800"
              />
            );
          case "paragraph":
            return (
              <p key={key}>
                {renderInlineMarkdown(block.lines.join(" "), key)}
              </p>
            );
        }
      })}
    </div>
  );
}
