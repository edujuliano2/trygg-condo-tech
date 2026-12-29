import { Skeleton } from "@/components/ui/skeleton";

export default function DocumentsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando documentos...</span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-10 w-80 max-w-full rounded-lg" />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Skeleton className="h-11 w-full sm:max-w-md" />
        <Skeleton className="hidden h-11 w-56 sm:block" />
      </div>
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-16 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
