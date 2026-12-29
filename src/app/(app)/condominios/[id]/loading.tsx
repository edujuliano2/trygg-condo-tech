import { Skeleton } from "@/components/ui/skeleton";

export default function CondominiumLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando condomínio...</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-10 w-80 max-w-full rounded-lg" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-28 w-full rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-40 w-full max-w-3xl rounded-lg" />
    </div>
  );
}
