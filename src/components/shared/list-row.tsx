import * as React from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";

interface ListRowProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  href?: string;
  className?: string;
}

export function ListRow({
  title,
  description,
  meta,
  leading,
  trailing,
  href,
  className,
}: ListRowProps) {
  const content = (
    <>
      {leading ? <div className="flex shrink-0 items-center">{leading}</div> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2 font-medium text-foreground">
          {title}
        </div>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        {meta ? <div className="text-xs text-muted-foreground">{meta}</div> : null}
      </div>
      {trailing ? (
        <div className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
          {trailing}
        </div>
      ) : null}
    </>
  );

  const classes = cn(
    "flex items-center gap-4 rounded-lg border border-border bg-card p-4 shadow-xs transition-colors",
    href &&
      "hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
    className,
  );

  if (href) {
    return (
      <Link href={href} className={classes} data-slot="list-row">
        {content}
      </Link>
    );
  }

  return (
    <div className={classes} data-slot="list-row">
      {content}
    </div>
  );
}

export interface DataListItem {
  label: string;
  value: React.ReactNode;
}

interface DataListProps {
  items: readonly DataListItem[];
  className?: string;
}

export function DataList({ items, className }: DataListProps) {
  return (
    <dl data-slot="data-list" className={cn("grid gap-4 sm:grid-cols-2", className)}>
      {items.map((item, index) => (
        <div key={`${item.label}-${index}`} className="flex flex-col gap-1">
          <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {item.label}
          </dt>
          <dd className="text-sm break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
