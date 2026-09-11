import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { APP_NAME, SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/brand";

export function LegalDocument({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-6 py-4 flex items-center justify-between max-w-3xl mx-auto">
        <Link to="/" className="font-semibold tracking-tight">
          {APP_NAME}
        </Link>
        <nav className="flex gap-4 text-sm text-muted-foreground">
          <Link to="/privacy" className="hover:text-foreground">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-foreground">
            Terms
          </Link>
        </nav>
      </header>
      <article className="max-w-3xl mx-auto px-6 py-10 pb-20">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated {updated}</p>
        <div className="mt-8 flex flex-col gap-5 text-sm leading-relaxed text-muted-foreground [&_h2]:text-foreground [&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-2 [&_a]:text-primary [&_a]:underline">
          {children}
        </div>
        <p className="mt-10 text-xs text-muted-foreground">
          Questions: <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a>
        </p>
      </article>
    </div>
  );
}
