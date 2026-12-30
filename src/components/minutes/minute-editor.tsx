"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Save } from "lucide-react";

import { saveMinuteDraftAction } from "@/app/(app)/condominios/[id]/atas/actions";
import { ApproveMinuteDialog } from "@/components/minutes/approve-minute-dialog";
import { DeleteMinuteDialog } from "@/components/minutes/delete-minute-dialog";
import { NewMinuteVersionSheet } from "@/components/minutes/new-minute-version-sheet";
import { VoiceInput } from "@/components/shared/voice-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MINUTE_BODY_MAX_CHARS, MINUTE_TITLE_MAX_CHARS } from "@/lib/minutes/constants";
import type { MinuteStructuredInput, MinuteUsageSummary } from "@/server/minutes/types";

interface MinuteEditorProps {
  condominiumId: string;
  minuteId: string;
  initialTitle: string;
  initialBody: string;
  initialLockVersion: number;
  initialMeeting: MinuteStructuredInput;
  usage: MinuteUsageSummary | null;
}

export function MinuteEditor({
  condominiumId,
  minuteId,
  initialTitle,
  initialBody,
  initialLockVersion,
  initialMeeting,
  usage,
}: MinuteEditorProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [lockVersion, setLockVersion] = useState(initialLockVersion);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) {
      return;
    }

    setIsSaving(true);
    setSuccessMessage(null);
    setFormError(null);
    setConflict(false);
    setFieldErrors({});

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      formData.set("minuteId", minuteId);
      formData.set("expectedLockVersion", String(lockVersion));
      formData.set("title", title);
      formData.set("body", body);

      const result = await saveMinuteDraftAction(formData);

      if (!result.ok) {
        const errors = result.fieldErrors ?? {};
        setFieldErrors(errors);
        setConflict(Boolean(result.conflict));
        setFormError(
          result.formError ??
            (Object.keys(errors).length > 0
              ? null
              : "Não foi possível salvar o rascunho agora. Tente novamente em instantes."),
        );

        const firstField = ["title", "body"].find((field) => errors[field]?.[0]);
        if (firstField === "title") document.getElementById("minute-title")?.focus();
        if (firstField === "body") document.getElementById("minute-body")?.focus();
        return;
      }

      setSuccessMessage(result.message ?? "Rascunho salvo com sucesso.");
      if (typeof result.lockVersion === "number") {
        setLockVersion(result.lockVersion);
      } else {
        setLockVersion((current) => current + 1);
      }
      router.refresh();
    } catch {
      setFormError("Não foi possível salvar o rascunho agora. Tente novamente em instantes.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5" aria-busy={isSaving}>
        {successMessage ? (
          <Alert variant="success">
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        ) : null}

        {formError ? (
          <Alert variant="destructive">
            <AlertDescription>
              {formError}
              {conflict ? (
                <span className="mt-2 block">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => window.location.reload()}
                  >
                    Recarregar ata
                  </Button>
                </span>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="minute-title">Título da ata</Label>
          <Input
            id="minute-title"
            name="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={MINUTE_TITLE_MAX_CHARS}
            disabled={isSaving}
            aria-invalid={Boolean(fieldErrors.title?.[0]) || undefined}
            aria-describedby={fieldErrors.title?.[0] ? "minute-title-error" : "minute-title-hint"}
          />
          {fieldErrors.title?.[0] ? (
            <p id="minute-title-error" role="alert" className="text-sm text-destructive-strong">
              {fieldErrors.title[0]}
            </p>
          ) : (
            <p id="minute-title-hint" className="text-xs text-muted-foreground">
              Entre 1 e {MINUTE_TITLE_MAX_CHARS} caracteres.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="minute-body">Corpo da ata</Label>
          <VoiceInput
            id="minute-body"
            name="body"
            value={body}
            onChange={setBody}
            rows={14}
            maxLength={MINUTE_BODY_MAX_CHARS}
            condominiumId={condominiumId}
            label="corpo da ata"
            disabled={isSaving}
            aria-invalid={Boolean(fieldErrors.body?.[0]) || undefined}
            aria-describedby={
              fieldErrors.body?.[0]
                ? "minute-body-error minute-body-count"
                : "minute-body-hint minute-body-count"
            }
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {fieldErrors.body?.[0] ? (
              <p id="minute-body-error" role="alert" className="text-sm text-destructive-strong">
                {fieldErrors.body[0]}
              </p>
            ) : (
              <p id="minute-body-hint" className="text-xs text-muted-foreground">
                Revise o texto e confirme os pontos marcados com [A CONFIRMAR]. Até{" "}
                {MINUTE_BODY_MAX_CHARS.toLocaleString("pt-BR")} caracteres.
              </p>
            )}
            <p id="minute-body-count" className="text-xs text-muted-foreground">
              {body.length}/{MINUTE_BODY_MAX_CHARS}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button type="submit" disabled={isSaving} className="h-11 sm:h-10">
            <Save className="size-4" aria-hidden="true" />
            {isSaving ? "Salvando..." : "Salvar alterações"}
          </Button>
          <NewMinuteVersionSheet
            condominiumId={condominiumId}
            minuteId={minuteId}
            expectedLockVersion={lockVersion}
            initialMeeting={initialMeeting}
            usage={usage}
          />
          <ApproveMinuteDialog
            condominiumId={condominiumId}
            minuteId={minuteId}
            expectedLockVersion={lockVersion}
            minuteTitle={title.trim() || initialTitle}
          />
          <DeleteMinuteDialog
            condominiumId={condominiumId}
            minuteId={minuteId}
            minuteTitle={title.trim() || initialTitle}
          />
        </div>
      </form>
    </div>
  );
}
