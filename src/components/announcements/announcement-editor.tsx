"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Save } from "lucide-react";

import { saveAnnouncementDraftAction } from "@/app/(app)/condominios/[id]/comunicados/actions";
import { ApproveAnnouncementDialog } from "@/components/announcements/approve-announcement-dialog";
import { DeleteAnnouncementDialog } from "@/components/announcements/delete-announcement-dialog";
import { NewVersionSheet } from "@/components/announcements/new-version-sheet";
import { VoiceInput } from "@/components/shared/voice-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ANNOUNCEMENT_BODY_MAX_CHARS,
  ANNOUNCEMENT_OTHER_SUBJECT_PLACEHOLDER,
  ANNOUNCEMENT_SUBJECT_MAX_CHARS,
  ANNOUNCEMENT_SUBJECT_OPTIONS,
  ANNOUNCEMENT_SUBJECT_OTHER_LABEL,
  ANNOUNCEMENT_TITLE_MAX_CHARS,
} from "@/lib/announcements/constants";
import type { AnnouncementUsageSummary } from "@/server/announcements/types";

interface AnnouncementEditorProps {
  condominiumId: string;
  announcementId: string;
  initialTitle: string;
  initialSubject: string;
  initialBody: string;
  initialLockVersion: number;
  solicitation: string | null;
  usage: AnnouncementUsageSummary | null;
}

const SUBJECT_OPTIONS = ANNOUNCEMENT_SUBJECT_OPTIONS as readonly string[];

export function AnnouncementEditor({
  condominiumId,
  announcementId,
  initialTitle,
  initialSubject,
  initialBody,
  initialLockVersion,
  solicitation,
  usage,
}: AnnouncementEditorProps) {
  const router = useRouter();
  const isKnownOption = SUBJECT_OPTIONS.includes(initialSubject);
  const [title, setTitle] = useState(initialTitle);
  const [subjectOption, setSubjectOption] = useState(
    isKnownOption ? initialSubject : ANNOUNCEMENT_SUBJECT_OTHER_LABEL,
  );
  const [otherSubject, setOtherSubject] = useState(isKnownOption ? "" : initialSubject);
  const [body, setBody] = useState(initialBody);
  const [lockVersion, setLockVersion] = useState(initialLockVersion);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const effectiveSubject =
    subjectOption === ANNOUNCEMENT_SUBJECT_OTHER_LABEL ? otherSubject : subjectOption;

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
      formData.set("announcementId", announcementId);
      formData.set("expectedLockVersion", String(lockVersion));
      formData.set("title", title);
      formData.set("subject", effectiveSubject);
      formData.set("body", body);

      const result = await saveAnnouncementDraftAction(formData);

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

        const firstField = ["title", "subject", "body"].find((field) => errors[field]?.[0]);
        if (firstField === "title") document.getElementById("announcement-title")?.focus();
        if (firstField === "subject") {
          document
            .getElementById(
              subjectOption === ANNOUNCEMENT_SUBJECT_OTHER_LABEL
                ? "announcement-subject-other"
                : "announcement-subject",
            )
            ?.focus();
        }
        if (firstField === "body") document.getElementById("announcement-body")?.focus();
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
                    Recarregar comunicado
                  </Button>
                </span>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="announcement-title">Título</Label>
          <Input
            id="announcement-title"
            name="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={ANNOUNCEMENT_TITLE_MAX_CHARS}
            disabled={isSaving}
            aria-invalid={Boolean(fieldErrors.title?.[0]) || undefined}
            aria-describedby={
              fieldErrors.title?.[0] ? "announcement-title-error" : "announcement-title-hint"
            }
          />
          {fieldErrors.title?.[0] ? (
            <p
              id="announcement-title-error"
              role="alert"
              className="text-sm text-destructive-strong"
            >
              {fieldErrors.title[0]}
            </p>
          ) : (
            <p id="announcement-title-hint" className="text-xs text-muted-foreground">
              Entre 1 e {ANNOUNCEMENT_TITLE_MAX_CHARS} caracteres.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="announcement-subject">Assunto</Label>
          <select
            id="announcement-subject"
            value={subjectOption}
            onChange={(event) => setSubjectOption(event.target.value)}
            disabled={isSaving}
            aria-invalid={Boolean(fieldErrors.subject?.[0]) || undefined}
            aria-describedby={
              fieldErrors.subject?.[0] ? "announcement-subject-error" : "announcement-subject-hint"
            }
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {ANNOUNCEMENT_SUBJECT_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
            <option value={ANNOUNCEMENT_SUBJECT_OTHER_LABEL}>
              {ANNOUNCEMENT_SUBJECT_OTHER_LABEL}
            </option>
          </select>
          {subjectOption === ANNOUNCEMENT_SUBJECT_OTHER_LABEL ? (
            <Input
              id="announcement-subject-other"
              name="subject"
              value={otherSubject}
              onChange={(event) => setOtherSubject(event.target.value)}
              maxLength={ANNOUNCEMENT_SUBJECT_MAX_CHARS}
              placeholder={ANNOUNCEMENT_OTHER_SUBJECT_PLACEHOLDER}
              disabled={isSaving}
              aria-label="Outro assunto"
              aria-invalid={Boolean(fieldErrors.subject?.[0]) || undefined}
              aria-describedby="announcement-subject-hint"
            />
          ) : null}
          {fieldErrors.subject?.[0] ? (
            <p
              id="announcement-subject-error"
              role="alert"
              className="text-sm text-destructive-strong"
            >
              {fieldErrors.subject[0]}
            </p>
          ) : (
            <p id="announcement-subject-hint" className="text-xs text-muted-foreground">
              Sugestão da IA; confirme ou edite. Escolha um exemplo ou “Outro” (até{" "}
              {ANNOUNCEMENT_SUBJECT_MAX_CHARS} caracteres).
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="announcement-body">Corpo do comunicado</Label>
          <VoiceInput
            id="announcement-body"
            name="body"
            value={body}
            onChange={setBody}
            rows={12}
            maxLength={ANNOUNCEMENT_BODY_MAX_CHARS}
            condominiumId={condominiumId}
            label="corpo do comunicado"
            disabled={isSaving}
            aria-invalid={Boolean(fieldErrors.body?.[0]) || undefined}
            aria-describedby={
              fieldErrors.body?.[0]
                ? "announcement-body-error announcement-body-count"
                : "announcement-body-hint announcement-body-count"
            }
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {fieldErrors.body?.[0] ? (
              <p
                id="announcement-body-error"
                role="alert"
                className="text-sm text-destructive-strong"
              >
                {fieldErrors.body[0]}
              </p>
            ) : (
              <p id="announcement-body-hint" className="text-xs text-muted-foreground">
                Revise o texto e confirme os pontos marcados com [A CONFIRMAR]. Até{" "}
                {ANNOUNCEMENT_BODY_MAX_CHARS.toLocaleString("pt-BR")} caracteres.
              </p>
            )}
            <p id="announcement-body-count" className="text-xs text-muted-foreground">
              {body.length}/{ANNOUNCEMENT_BODY_MAX_CHARS}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <Button type="submit" disabled={isSaving}>
            <Save className="size-4" aria-hidden="true" />
            {isSaving ? "Salvando..." : "Salvar alterações"}
          </Button>
          <NewVersionSheet
            condominiumId={condominiumId}
            announcementId={announcementId}
            expectedLockVersion={lockVersion}
            initialSolicitation={solicitation ?? ""}
            usage={usage}
          />
          <ApproveAnnouncementDialog
            condominiumId={condominiumId}
            announcementId={announcementId}
            expectedLockVersion={lockVersion}
            announcementTitle={title.trim() || initialTitle}
          />
          <DeleteAnnouncementDialog
            condominiumId={condominiumId}
            announcementId={announcementId}
            announcementTitle={title.trim() || initialTitle}
          />
        </div>
      </form>
    </div>
  );
}
