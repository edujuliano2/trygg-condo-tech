"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Detalhes internos são registrados apenas no console/observabilidade;
    // a interface exibe mensagem genérica em pt-BR.
    console.error("Erro inesperado na aplicação:", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Algo deu errado</h1>
      <p className="text-sm text-muted-foreground">
        Não foi possível concluir esta ação agora. Tente novamente em instantes.
      </p>
      <Button type="button" onClick={reset}>
        Tentar novamente
      </Button>
    </main>
  );
}
