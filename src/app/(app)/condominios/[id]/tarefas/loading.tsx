import { Skeleton } from "@/components/ui/skeleton";

export default function TasksLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando tarefas...</span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-10 w-96 max-w-full rounded-lg" />
      </div>
      <Skeleton className="h-10 w-80 max-w-full rounded-lg" />
      <div className="flex flex-col gap-3 sm:flex-row">
        <Skeleton className="h-11 w-full sm:max-w-md" />
        <Skeleton className="h-11 w-44" />
        <Skeleton className="h-11 w-64" />
      </div>
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-20 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
