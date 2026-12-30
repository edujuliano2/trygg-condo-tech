import { Skeleton } from "@/components/ui/skeleton";

export default function NewAnnouncementLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando formulário de comunicado...</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-20 w-full rounded-lg" />
      <div className="flex max-w-3xl flex-col gap-4 rounded-lg border border-border bg-card p-6">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-10 w-44" />
      </div>
    </div>
  );
}
