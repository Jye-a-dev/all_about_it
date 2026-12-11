import Image from "next/image";
import Link from "next/link";
import { APP_COPY } from "@/constants/copy";
import { cn } from "@/utils/cn";

export type BrandLogoVariant = "full" | "icon" | "admin";
export type BrandLogoSize = "sm" | "md" | "lg";

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  size?: BrandLogoSize;
  showText?: boolean;
  showVersion?: boolean;
  href?: string;
  priority?: boolean;
  className?: string;
}

const SIZE_CONFIG: Record<
  BrandLogoSize,
  {
    width: number;
    height: number;
    frameClass: string;
    imgClass: string;
    textClass: string;
  }
> = {
  sm: {
    width: 44,
    height: 25,
    frameClass: "h-7 px-1 rounded-md",
    imgClass: "h-6 w-[43px]",
    textClass: "text-sm",
  },
  md: {
    width: 52,
    height: 29,
    frameClass: "h-8 px-1 rounded-lg",
    imgClass: "h-7 w-[50px]",
    textClass: "text-sm",
  },
  lg: {
    width: 64,
    height: 36,
    frameClass: "h-10 px-1.5 rounded-lg",
    imgClass: "h-8 w-[57px]",
    textClass: "text-base",
  },
};

/**
 * Reusable AllAboutIT brand identity lockup with explicit dimensions (CLS = 0)
 * and adaptive light/dark workbench framing.
 */
export function BrandLogo({
  variant = "full",
  size = "md",
  showText,
  showVersion = false,
  href = "/",
  priority = false,
  className,
}: BrandLogoProps) {
  const config = SIZE_CONFIG[size];
  const shouldShowText = showText ?? variant !== "icon";

  const content = (
    <>
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center overflow-hidden border border-zinc-200/90 bg-white/95 shadow-2xs dark:border-zinc-700/80 dark:bg-white/95",
          config.frameClass
        )}
      >
        <Image
          src="/images/AllAboutIT-Logo.png"
          alt={APP_COPY.brandName}
          width={config.width}
          height={config.height}
          priority={priority}
          className={cn("object-contain select-none", config.imgClass)}
        />
      </span>

      {shouldShowText ? (
        <span className="inline-flex items-center gap-2">
          <span
            className={cn(
              "font-semibold tracking-tight text-zinc-950 dark:text-zinc-50",
              config.textClass
            )}
          >
            {APP_COPY.brandName}
          </span>

          {variant === "admin" ? (
            <span className="rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider text-zinc-600 uppercase dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              Admin
            </span>
          ) : null}

          {showVersion && variant !== "admin" ? (
            <span className="hidden rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-normal text-zinc-500 sm:inline-block dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              {APP_COPY.version}
            </span>
          ) : null}
        </span>
      ) : null}
    </>
  );

  const wrapperClass = cn(
    "inline-flex min-h-11 items-center gap-2.5 rounded-lg transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:focus-visible:ring-zinc-100",
    className
  );

  if (!href) {
    return <span className={wrapperClass}>{content}</span>;
  }

  return (
    <Link href={href} className={wrapperClass}>
      {content}
    </Link>
  );
}
