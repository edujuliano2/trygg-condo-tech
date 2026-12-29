export default function CondominiumsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando condomínios...</span>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="h-7 w-40 animate-pulse rounded-md bg-muted" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded-md bg-muted" />
        </div>
        <div className="h-9 w-36 animate-pulse rounded-md bg-muted" />
      </div>

      <div className="grid max-w-3xl gap-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="flex animate-pulse items-center justify-between gap-4 rounded-xl border bg-card p-4"
          >
            <div className="flex w-full flex-col gap-2">
              <div className="h-4 w-48 max-w-full rounded-md bg-muted" />
              <div className="h-3 w-64 max-w-full rounded-md bg-muted" />
            </div>
            <div className="h-4 w-20 shrink-0 rounded-md bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
