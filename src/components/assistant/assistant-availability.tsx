import Link from "next/link";

import { AssistantIndexingAutoRefresh } from "@/components/assistant/assistant-indexing-auto-refresh";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { CondominiumIndexingSummary } from "@/server/assistant/types";

interface AssistantAvailabilityProps {
  condominiumId: string;
  summary: CondominiumIndexingSummary;
}

/**
 * Estados de disponibilidade do assistente quando ainda não há documentos
 * indexados: indexação em andamento (auto-refresh), falha, apenas formatos
 * não indexáveis ou nenhum documento.
 */
export function AssistantAvailability({ condominiumId, summary }: AssistantAvailabilityProps) {
  if (summary.indexed > 0) {
    return null;
  }

  const documentsHref = `/condominios/${condominiumId}/documentos`;
  const newDocumentHref = `/condominios/${condominiumId}/documentos/novo`;
  const inProgress = summary.pending + summary.indexing;

  if (inProgress > 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Documentos em indexação — você poderá perguntar em instantes</CardTitle>
          <CardDescription>
            A indexação é automática e está em andamento (
            {inProgress === 1 ? "1 documento" : `${inProgress} documentos`}). Não é necessário fazer
            nada: o assistente será liberado assim que a indexação terminar.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
          <AssistantIndexingAutoRefresh active />
          {summary.failed > 0 ? (
            <p>
              Há também {summary.failed === 1 ? "1 documento" : `${summary.failed} documentos`} com
              falha na indexação. Você pode tentar novamente pela lista de documentos.
            </p>
          ) : null}
        </CardContent>
        <CardFooter className="mt-6">
          <Button asChild variant="outline">
            <Link href={documentsHref}>Ver documentos e estados</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  if (summary.failed > 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Não foi possível indexar os documentos</CardTitle>
          <CardDescription>
            {summary.failed === 1
              ? "A indexação automática de 1 documento falhou."
              : `A indexação automática de ${summary.failed} documentos falhou.`}{" "}
            Abra a lista de documentos para ver o motivo e usar “Tentar novamente”.
          </CardDescription>
        </CardHeader>
        <CardFooter className="mt-6">
          <Button asChild>
            <Link href={documentsHref}>Ver documentos e tentar novamente</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  if (summary.notIndexed > 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Somente PDF, DOCX e TXT podem ser consultados</CardTitle>
          <CardDescription>
            Os arquivos enviados (XLSX, PPTX, PNG ou JPG) continuam disponíveis para download, mas
            não são indexados pelo assistente. Envie um documento em PDF, DOCX ou TXT para começar a
            fazer perguntas.
          </CardDescription>
        </CardHeader>
        <CardFooter className="mt-6">
          <Button asChild>
            <Link href={newDocumentHref}>Enviar documento compatível</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>É necessário ter documentos indexados</CardTitle>
        <CardDescription>
          Envie um documento em PDF, DOCX ou TXT. A indexação é automática e leva alguns instantes;
          depois você poderá fazer perguntas aqui.
        </CardDescription>
      </CardHeader>
      <CardFooter className="mt-6">
        <Button asChild>
          <Link href={newDocumentHref}>Enviar documento</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
