import { Skeleton } from "@/components/ui/skeleton";

export default function AssistantLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando assistente de IA...</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-12 w-full rounded-lg" />
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <Skeleton className="hidden h-64 rounded-lg lg:block" />
        <div className="flex min-h-[420px] flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-16 w-3/4" />
          <Skeleton className="mt-auto h-24 w-full" />
        </div>
      </div>
    </div>
  );
}
