export default function AssistantLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando assistente de IA...</span>
      <div className="flex flex-col gap-2">
        <div className="h-3 w-40 animate-pulse rounded-md bg-muted" />
        <div className="h-7 w-56 animate-pulse rounded-md bg-muted" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-md bg-muted" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <div className="h-64 animate-pulse rounded-xl border bg-card" />
        <div className="flex min-h-[420px] animate-pulse flex-col gap-3 rounded-xl border bg-card p-4">
          <div className="h-4 w-48 rounded-md bg-muted" />
          <div className="h-16 w-3/4 rounded-md bg-muted" />
          <div className="mt-auto h-20 w-full rounded-md bg-muted" />
        </div>
      </div>
    </div>
  );
}
