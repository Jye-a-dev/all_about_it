import Link from "next/link";
import { BookOpen, Calculator, Home, Layers } from "lucide-react";
import { MinimalShell } from "@/components/layout/minimal-shell";
import { Button } from "@/components/ui/button";
import { ERROR_PAGES_COPY } from "@/constants/copy";

export default function NotFound() {
  return (
    <MinimalShell
      statusCode={ERROR_PAGES_COPY.e404.statusCode}
      title={ERROR_PAGES_COPY.e404.title}
      description={ERROR_PAGES_COPY.e404.description}
      maxWidthClass="max-w-xl"
    >
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Link href="/">
          <Button className="min-h-11 w-full gap-2">
            <Home className="h-4 w-4" />
            <span>{ERROR_PAGES_COPY.e404.backHomeLabel}</span>
          </Button>
        </Link>
        <Link href="/programing_language">
          <Button variant="outline" className="min-h-11 w-full gap-2">
            <BookOpen className="h-4 w-4" />
            <span>{ERROR_PAGES_COPY.e404.skillTreeLabel}</span>
          </Button>
        </Link>
        <Link href="/framework">
          <Button variant="outline" className="min-h-11 w-full gap-2">
            <Layers className="h-4 w-4" />
            <span>{ERROR_PAGES_COPY.e404.frameworkLabel}</span>
          </Button>
        </Link>
        <Link href="/calculator">
          <Button variant="outline" className="min-h-11 w-full gap-2">
            <Calculator className="h-4 w-4" />
            <span>{ERROR_PAGES_COPY.e404.calculatorLabel}</span>
          </Button>
        </Link>
      </div>
    </MinimalShell>
  );
}
