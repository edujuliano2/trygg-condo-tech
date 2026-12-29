export default function CondominiumDetailsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando condomínio...</span>

      <div className="flex flex-col gap-2">
        <div className="h-3 w-32 animate-pulse rounded-md bg-muted" />
        <div className="h-7 w-56 max-w-full animate-pulse rounded-md bg-muted" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-md bg-muted" />
      </div>

      <div className="max-w-2xl animate-pulse rounded-xl border bg-card p-6">
        <div className="flex flex-col gap-4">
          <div className="h-5 w-32 rounded-md bg-muted" />
          <div className="flex flex-col gap-2">
            <div className="h-3 w-16 rounded-md bg-muted" />
            <div className="h-4 w-48 max-w-full rounded-md bg-muted" />
          </div>
          <div className="flex flex-col gap-2">
            <div className="h-3 w-20 rounded-md bg-muted" />
            <div className="h-4 w-64 max-w-full rounded-md bg-muted" />
          </div>
        </div>
      </div>

      <div className="max-w-2xl animate-pulse rounded-xl border bg-card p-6">
        <div className="flex flex-col gap-4">
          <div className="h-5 w-36 rounded-md bg-muted" />
          <div className="h-9 w-full rounded-md bg-muted" />
          <div className="h-9 w-full rounded-md bg-muted" />
          <div className="h-9 w-40 rounded-md bg-muted" />
        </div>
      </div>
    </div>
  );
}
