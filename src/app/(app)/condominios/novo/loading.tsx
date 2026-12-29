import { Skeleton } from "@/components/ui/skeleton";

export default function NewCondominiumLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando formulário...</span>

      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      <div className="flex max-w-2xl flex-col gap-4 rounded-lg border border-border bg-card p-6">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-10 w-44" />
      </div>
    </div>
  );
}
