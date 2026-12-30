"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Sparkles, Trash2 } from "lucide-react";

import { generateMinuteAction } from "@/app/(app)/condominios/[id]/atas/actions";
import { VoiceInput } from "@/components/shared/voice-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MINUTE_AGENDA_ITEM_MAX_CHARS,
  MINUTE_BODY_MAX_CHARS,
  MINUTE_DELIBERATIONS_MAX_CHARS,
  MINUTE_LOCATION_MAX_CHARS,
  MINUTE_MAX_AGENDA_ITEMS,
  MINUTE_MAX_PARTICIPANTS,
  MINUTE_MEETING_TYPE_LABELS,
  MINUTE_MEETING_TYPE_OTHER_MAX_CHARS,
  MINUTE_MEETING_TYPE_VALUES,
  MINUTE_NOTES_MAX_CHARS,
  MINUTE_PARTICIPANT_NAME_MAX_CHARS,
  MINUTE_PARTICIPANT_ROLE_MAX_CHARS,
} from "@/lib/minutes/constants";
import { isValidDateOnly } from "@/lib/validation/date-only";
import type { MinuteStructuredInput, MinuteUsageSummary } from "@/server/minutes/types";

interface MinuteFormProps {
  condominiumId: string;
  minuteId?: string;
  expectedLockVersion?: number;
  initialMeeting?: MinuteStructuredInput | null;
  usage: MinuteUsageSummary | null;
  submitLabel?: string;
  onSuccess?: () => void;
}

interface ParticipantDraft {
  name: string;
  role: string;
}

const FORM_FIELD_ORDER = [
  "meetingType",
  "meetingTypeOther",
  "meetingDate",
  "meetingTime",
  "location",
  "participants",
  "agendaItems",
  "deliberations",
  "notes",
] as const;

function focusField(field: string) {
  const rootField = field.split(".")[0] ?? field;

  if (rootField === "participants") {
    document.getElementById("minute-participant-name-0")?.focus();
  } else if (rootField === "agendaItems") {
    document.getElementById("minute-agenda-0")?.focus();
  } else {
    const ids: Record<string, string> = {
      meetingType: "minute-meeting-type",
      meetingTypeOther: "minute-meeting-type-other",
      meetingDate: "minute-meeting-date",
      meetingTime: "minute-meeting-time",
      location: "minute-location",
      deliberations: "minute-deliberations",
      notes: "minute-notes",
    };
    const id = ids[rootField];
    if (id) {
      document.getElementById(id)?.focus();
    }
  }
}

export function MinuteForm({
  condominiumId,
  minuteId,
  expectedLockVersion,
  initialMeeting,
  usage,
  submitLabel,
  onSuccess,
}: MinuteFormProps) {
  const router = useRouter();
  const [meetingType, setMeetingType] = useState<string>(initialMeeting?.meetingType ?? "ago");
  const [meetingTypeOther, setMeetingTypeOther] = useState(initialMeeting?.meetingTypeOther ?? "");
  const [meetingDate, setMeetingDate] = useState(initialMeeting?.meetingDate ?? "");
  const [meetingTime, setMeetingTime] = useState(initialMeeting?.meetingTime ?? "");
  const [location, setLocation] = useState(initialMeeting?.location ?? "");
  const [participants, setParticipants] = useState<ParticipantDraft[]>(
    initialMeeting?.participants.map((participant) => ({
      name: participant.name,
      role: participant.role ?? "",
    })) ?? [],
  );
  const [agendaItems, setAgendaItems] = useState<string[]>(
    initialMeeting?.agendaItems.length ? initialMeeting.agendaItems : [""],
  );
  const [deliberations, setDeliberations] = useState(initialMeeting?.deliberations ?? "");
  const [notes, setNotes] = useState(initialMeeting?.notes ?? "");
  const [isGenerating, setIsGenerating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const limitReached = Boolean(
    usage &&
    (usage.userUsedHour >= usage.userLimitHour || usage.orgUsedMonth >= usage.orgLimitMonth),
  );
  const canSubmit = !isGenerating && !limitReached;

  function updateParticipant(index: number, patch: Partial<ParticipantDraft>) {
    setParticipants((current) =>
      current.map((participant, position) =>
        position === index ? { ...participant, ...patch } : participant,
      ),
    );
  }

  function addParticipant() {
    if (participants.length >= MINUTE_MAX_PARTICIPANTS) {
      return;
    }
    setParticipants((current) => [...current, { name: "", role: "" }]);
  }

  function removeParticipant(index: number) {
    setParticipants((current) => current.filter((_, position) => position !== index));
  }

  function updateAgenda(index: number, value: string) {
    setAgendaItems((current) =>
      current.map((item, position) => (position === index ? value : item)),
    );
  }

  function addAgendaItem() {
    if (agendaItems.length >= MINUTE_MAX_AGENDA_ITEMS) {
      return;
    }
    setAgendaItems((current) => [...current, ""]);
  }

  function removeAgendaItem(index: number) {
    setAgendaItems((current) =>
      current.length <= 1
        ? current.map((item, position) => (position === index ? "" : item))
        : current.filter((_, position) => position !== index),
    );
  }

  function moveAgendaItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= agendaItems.length) {
      return;
    }
    setAgendaItems((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      if (item !== undefined) {
        next.splice(target, 0, item);
      }
      return next;
    });
  }

  function validate(): {
    errors: Record<string, string[]>;
    payload: {
      meetingTypeOther: string;
      meetingDate: string;
      meetingTime: string;
      location: string;
      participants: ParticipantDraft[];
      agendaItems: string[];
      deliberations: string;
      notes: string;
    };
  } {
    const errors: Record<string, string[]> = {};

    if (!MINUTE_MEETING_TYPE_VALUES.includes(meetingType as never)) {
      errors.meetingType = ["Selecione o tipo de reunião."];
    }

    const otherTrimmed = meetingTypeOther.trim();
    if (meetingType === "outro") {
      if (!otherTrimmed) {
        errors.meetingTypeOther = ["Descreva o tipo de reunião quando selecionar “Outro”."];
      } else if (otherTrimmed.length > MINUTE_MEETING_TYPE_OTHER_MAX_CHARS) {
        errors.meetingTypeOther = [
          `O texto de “Outro” deve ter no máximo ${MINUTE_MEETING_TYPE_OTHER_MAX_CHARS} caracteres.`,
        ];
      }
    } else if (otherTrimmed) {
      errors.meetingTypeOther = ["Selecione “Outro” para usar um tipo personalizado."];
    }

    if (!meetingDate.trim()) {
      errors.meetingDate = ["Informe a data da reunião."];
    } else if (!isValidDateOnly(meetingDate.trim())) {
      errors.meetingDate = ["Informe uma data válida."];
    }

    const timeTrimmed = meetingTime.trim();
    if (timeTrimmed && !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeTrimmed)) {
      errors.meetingTime = ["Informe o horário no formato HH:MM."];
    }

    if (location.trim().length > MINUTE_LOCATION_MAX_CHARS) {
      errors.location = [`O local deve ter no máximo ${MINUTE_LOCATION_MAX_CHARS} caracteres.`];
    }

    if (participants.length > MINUTE_MAX_PARTICIPANTS) {
      errors.participants = [`Informe no máximo ${MINUTE_MAX_PARTICIPANTS} participantes.`];
    } else {
      const invalidParticipant = participants.findIndex(
        (participant) =>
          participant.name.trim().length === 0 ||
          participant.name.trim().length > MINUTE_PARTICIPANT_NAME_MAX_CHARS ||
          participant.role.trim().length > MINUTE_PARTICIPANT_ROLE_MAX_CHARS,
      );
      if (invalidParticipant >= 0) {
        const participant = participants[invalidParticipant];
        if (!participant?.name.trim()) {
          errors.participants = ["Informe o nome do participante."];
        } else if (participant.name.trim().length > MINUTE_PARTICIPANT_NAME_MAX_CHARS) {
          errors.participants = [
            `O nome do participante deve ter no máximo ${MINUTE_PARTICIPANT_NAME_MAX_CHARS} caracteres.`,
          ];
        } else {
          errors.participants = [
            `O papel/unidade deve ter no máximo ${MINUTE_PARTICIPANT_ROLE_MAX_CHARS} caracteres.`,
          ];
        }
      }
    }

    const nonEmptyAgenda = agendaItems.map((item) => item.trim()).filter((item) => item.length > 0);
    if (nonEmptyAgenda.length === 0) {
      errors.agendaItems = ["Informe ao menos uma pauta da reunião."];
    } else if (nonEmptyAgenda.length > MINUTE_MAX_AGENDA_ITEMS) {
      errors.agendaItems = [`Informe no máximo ${MINUTE_MAX_AGENDA_ITEMS} pautas.`];
    } else if (nonEmptyAgenda.some((item) => item.length > MINUTE_AGENDA_ITEM_MAX_CHARS)) {
      errors.agendaItems = [
        `Cada pauta deve ter no máximo ${MINUTE_AGENDA_ITEM_MAX_CHARS} caracteres.`,
      ];
    }

    if (deliberations.trim().length > MINUTE_DELIBERATIONS_MAX_CHARS) {
      errors.deliberations = [
        `As deliberações devem ter no máximo ${MINUTE_DELIBERATIONS_MAX_CHARS.toLocaleString("pt-BR")} caracteres.`,
      ];
    }

    if (notes.trim().length > MINUTE_NOTES_MAX_CHARS) {
      errors.notes = [
        `As notas devem ter no máximo ${MINUTE_NOTES_MAX_CHARS.toLocaleString("pt-BR")} caracteres.`,
      ];
    }

    return {
      errors,
      payload: {
        meetingTypeOther: otherTrimmed,
        meetingDate: meetingDate.trim(),
        meetingTime: timeTrimmed,
        location: location.trim(),
        participants: participants.map((participant) => ({
          name: participant.name.trim(),
          role: participant.role.trim(),
        })),
        agendaItems: nonEmptyAgenda,
        deliberations: deliberations.trim(),
        notes: notes.trim(),
      },
    };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isGenerating) {
      return;
    }

    setFormError(null);
    setConflict(false);
    setFieldErrors({});

    const { errors, payload } = validate();

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const first = FORM_FIELD_ORDER.find((field) => errors[field]);
      if (first) {
        focusField(first);
      }
      return;
    }

    if (limitReached) {
      setFormError(
        "Limite de gerações de atas atingido neste período. Aguarde a renovação do limite para gerar novas atas.",
      );
      return;
    }

    setIsGenerating(true);

    try {
      const formData = new FormData();
      formData.set("condominiumId", condominiumId);
      if (minuteId) {
        formData.set("minuteId", minuteId);
      }
      if (typeof expectedLockVersion === "number") {
        formData.set("expectedLockVersion", String(expectedLockVersion));
      }
      formData.set("meetingType", meetingType);
      formData.set("meetingTypeOther", payload.meetingTypeOther);
      formData.set("meetingDate", payload.meetingDate);
      formData.set("meetingTime", payload.meetingTime);
      formData.set("location", payload.location);
      formData.set(
        "participants",
        JSON.stringify(
          payload.participants.map((participant) => ({
            name: participant.name,
            role: participant.role || null,
          })),
        ),
      );
      formData.set("agendaItems", JSON.stringify(payload.agendaItems));
      formData.set("deliberations", payload.deliberations);
      formData.set("notes", payload.notes);

      const result = await generateMinuteAction(formData);

      if (!result.ok) {
        const errorsFromAction = result.fieldErrors ?? {};
        setFieldErrors(errorsFromAction);
        setConflict(Boolean(result.conflict));
        setFormError(
          result.formError ??
            (Object.keys(errorsFromAction).length > 0
              ? null
              : "Não foi possível gerar a ata agora. Suas informações foram mantidas; tente novamente em instantes."),
        );
        const firstKey = Object.keys(errorsFromAction).find(
          (key) => (errorsFromAction[key]?.length ?? 0) > 0,
        );
        if (firstKey) {
          focusField(firstKey);
        }
        return;
      }

      if (onSuccess) {
        onSuccess();
        router.refresh();
        return;
      }

      if (result.minuteId) {
        router.push(`/condominios/${condominiumId}/atas/${result.minuteId}`);
        router.refresh();
      }
    } catch {
      setFormError(
        "Não foi possível gerar a ata agora. Suas informações foram mantidas; tente novamente em instantes.",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  const errorFor = (field: string) => fieldErrors[field]?.[0] ?? null;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-col gap-5"
      aria-busy={isGenerating}
    >
      {limitReached ? (
        <Alert variant="warning">
          <AlertDescription>
            Limite de gerações de atas atingido neste período. Aguarde a renovação do limite para
            gerar novas atas.
          </AlertDescription>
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="minute-meeting-type">Tipo de reunião</Label>
          <select
            id="minute-meeting-type"
            value={meetingType}
            onChange={(event) => setMeetingType(event.target.value)}
            disabled={isGenerating}
            aria-required="true"
            aria-invalid={Boolean(errorFor("meetingType")) || undefined}
            aria-describedby={errorFor("meetingType") ? "minute-meeting-type-error" : undefined}
            className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {MINUTE_MEETING_TYPE_VALUES.map((option) => (
              <option key={option} value={option}>
                {MINUTE_MEETING_TYPE_LABELS[option]}
              </option>
            ))}
          </select>
          {errorFor("meetingType") ? (
            <p
              id="minute-meeting-type-error"
              role="alert"
              className="text-sm text-destructive-strong"
            >
              {errorFor("meetingType")}
            </p>
          ) : null}
        </div>

        {meetingType === "outro" ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="minute-meeting-type-other">Descreva o tipo de reunião</Label>
            <Input
              id="minute-meeting-type-other"
              value={meetingTypeOther}
              onChange={(event) => setMeetingTypeOther(event.target.value)}
              maxLength={MINUTE_MEETING_TYPE_OTHER_MAX_CHARS}
              disabled={isGenerating}
              aria-required="true"
              aria-invalid={Boolean(errorFor("meetingTypeOther")) || undefined}
              aria-describedby={
                errorFor("meetingTypeOther")
                  ? "minute-meeting-type-other-error"
                  : "minute-meeting-type-other-hint"
              }
            />
            {errorFor("meetingTypeOther") ? (
              <p
                id="minute-meeting-type-other-error"
                role="alert"
                className="text-sm text-destructive-strong"
              >
                {errorFor("meetingTypeOther")}
              </p>
            ) : (
              <p id="minute-meeting-type-other-hint" className="text-xs text-muted-foreground">
                Até {MINUTE_MEETING_TYPE_OTHER_MAX_CHARS} caracteres.
              </p>
            )}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="minute-meeting-date">Data da reunião</Label>
          <Input
            id="minute-meeting-date"
            type="date"
            value={meetingDate}
            onChange={(event) => setMeetingDate(event.target.value)}
            disabled={isGenerating}
            aria-required="true"
            aria-invalid={Boolean(errorFor("meetingDate")) || undefined}
            aria-describedby={errorFor("meetingDate") ? "minute-meeting-date-error" : undefined}
          />
          {errorFor("meetingDate") ? (
            <p
              id="minute-meeting-date-error"
              role="alert"
              className="text-sm text-destructive-strong"
            >
              {errorFor("meetingDate")}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="minute-meeting-time">Hora (opcional)</Label>
          <Input
            id="minute-meeting-time"
            type="time"
            value={meetingTime}
            onChange={(event) => setMeetingTime(event.target.value)}
            disabled={isGenerating}
            aria-invalid={Boolean(errorFor("meetingTime")) || undefined}
            aria-describedby={errorFor("meetingTime") ? "minute-meeting-time-error" : undefined}
          />
          {errorFor("meetingTime") ? (
            <p
              id="minute-meeting-time-error"
              role="alert"
              className="text-sm text-destructive-strong"
            >
              {errorFor("meetingTime")}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="minute-location">Local (opcional)</Label>
          <Input
            id="minute-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            maxLength={MINUTE_LOCATION_MAX_CHARS}
            disabled={isGenerating}
            aria-invalid={Boolean(errorFor("location")) || undefined}
            aria-describedby={errorFor("location") ? "minute-location-error" : undefined}
          />
          {errorFor("location") ? (
            <p id="minute-location-error" role="alert" className="text-sm text-destructive-strong">
              {errorFor("location")}
            </p>
          ) : null}
        </div>
      </div>

      <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">Participantes (opcional)</legend>
        <p className="text-xs text-muted-foreground">
          Lista textual de participantes: nome obrigatório e papel/unidade opcional (máx.{" "}
          {MINUTE_MAX_PARTICIPANTS} pessoas). Não há contas ou convites neste incremento.
        </p>
        {participants.length > 0 ? (
          <div className="flex flex-col gap-2">
            {participants.map((participant, index) => (
              <div
                key={index}
                className="grid gap-2 rounded-md border border-border bg-background p-3 sm:grid-cols-[1fr_1fr_auto]"
              >
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`minute-participant-name-${index}`} className="sr-only">
                    Nome do participante {index + 1}
                  </Label>
                  <Input
                    id={`minute-participant-name-${index}`}
                    value={participant.name}
                    onChange={(event) => updateParticipant(index, { name: event.target.value })}
                    maxLength={MINUTE_PARTICIPANT_NAME_MAX_CHARS}
                    disabled={isGenerating}
                    placeholder="Nome"
                    aria-label={`Nome do participante ${index + 1}`}
                    aria-invalid={Boolean(errorFor("participants")) || undefined}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`minute-participant-role-${index}`} className="sr-only">
                    Papel ou unidade do participante {index + 1} (opcional)
                  </Label>
                  <Input
                    id={`minute-participant-role-${index}`}
                    value={participant.role}
                    onChange={(event) => updateParticipant(index, { role: event.target.value })}
                    maxLength={MINUTE_PARTICIPANT_ROLE_MAX_CHARS}
                    disabled={isGenerating}
                    placeholder="Papel/unidade (opcional)"
                    aria-label={`Papel ou unidade do participante ${index + 1} (opcional)`}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 sm:size-10"
                  onClick={() => removeParticipant(index)}
                  disabled={isGenerating}
                  aria-label={`Remover participante ${index + 1}`}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum participante informado ainda.</p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 sm:h-10"
            onClick={addParticipant}
            disabled={isGenerating || participants.length >= MINUTE_MAX_PARTICIPANTS}
          >
            <Plus className="size-4" aria-hidden="true" />
            Adicionar participante
          </Button>
          <span className="text-xs text-muted-foreground">
            {participants.length}/{MINUTE_MAX_PARTICIPANTS}
          </span>
        </div>
        {errorFor("participants") ? (
          <p
            id="minute-participants-error"
            role="alert"
            className="text-sm text-destructive-strong"
          >
            {errorFor("participants")}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">Pautas da reunião</legend>
        <p className="text-xs text-muted-foreground">
          Lista ordenada de pautas (mín. 1, máx. {MINUTE_MAX_AGENDA_ITEMS}; até{" "}
          {MINUTE_AGENDA_ITEM_MAX_CHARS} caracteres por item).
        </p>
        <div className="flex flex-col gap-2">
          {agendaItems.map((item, index) => (
            <div key={index} className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <div className="flex flex-1 flex-col gap-1">
                <Label htmlFor={`minute-agenda-${index}`} className="sr-only">
                  Pauta {index + 1}
                </Label>
                <Input
                  id={`minute-agenda-${index}`}
                  value={item}
                  onChange={(event) => updateAgenda(index, event.target.value)}
                  maxLength={MINUTE_AGENDA_ITEM_MAX_CHARS}
                  disabled={isGenerating}
                  placeholder={`Pauta ${index + 1}`}
                  aria-label={`Pauta ${index + 1}`}
                  aria-invalid={Boolean(errorFor("agendaItems")) || undefined}
                />
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 sm:size-10"
                  onClick={() => moveAgendaItem(index, -1)}
                  disabled={isGenerating || index === 0}
                  aria-label={`Mover pauta ${index + 1} para cima`}
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 sm:size-10"
                  onClick={() => moveAgendaItem(index, 1)}
                  disabled={isGenerating || index === agendaItems.length - 1}
                  aria-label={`Mover pauta ${index + 1} para baixo`}
                >
                  <ArrowDown className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 sm:size-10"
                  onClick={() => removeAgendaItem(index)}
                  disabled={isGenerating}
                  aria-label={`Remover pauta ${index + 1}`}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 sm:h-10"
            onClick={addAgendaItem}
            disabled={isGenerating || agendaItems.length >= MINUTE_MAX_AGENDA_ITEMS}
          >
            <Plus className="size-4" aria-hidden="true" />
            Adicionar pauta
          </Button>
          <span className="text-xs text-muted-foreground">
            {agendaItems.length}/{MINUTE_MAX_AGENDA_ITEMS}
          </span>
        </div>
        {errorFor("agendaItems") ? (
          <p
            id="minute-agenda-items-error"
            role="alert"
            className="text-sm text-destructive-strong"
          >
            {errorFor("agendaItems")}
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="minute-deliberations">Deliberações / decisões (opcional)</Label>
        <VoiceInput
          id="minute-deliberations"
          value={deliberations}
          onChange={setDeliberations}
          rows={4}
          maxLength={MINUTE_DELIBERATIONS_MAX_CHARS}
          condominiumId={condominiumId}
          label="deliberações da ata"
          disabled={isGenerating}
          placeholder="Ex.: Orçamento aprovado por unanimidade; contratação da manutenção aprovada."
          aria-invalid={Boolean(errorFor("deliberations")) || undefined}
          aria-describedby={
            errorFor("deliberations")
              ? "minute-deliberations-error minute-deliberations-count"
              : "minute-deliberations-hint minute-deliberations-count"
          }
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {errorFor("deliberations") ? (
            <p
              id="minute-deliberations-error"
              role="alert"
              className="text-sm text-destructive-strong"
            >
              {errorFor("deliberations")}
            </p>
          ) : (
            <p id="minute-deliberations-hint" className="text-xs text-muted-foreground">
              Informe somente o que foi deliberado/decisão; a IA não cria decisões sozinha.
            </p>
          )}
          <p id="minute-deliberations-count" className="text-xs text-muted-foreground">
            {deliberations.length}/{MINUTE_DELIBERATIONS_MAX_CHARS}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="minute-notes">Notas / informações da reunião (opcional)</Label>
        <VoiceInput
          id="minute-notes"
          value={notes}
          onChange={setNotes}
          rows={4}
          maxLength={MINUTE_NOTES_MAX_CHARS}
          condominiumId={condominiumId}
          label="notas da reunião"
          disabled={isGenerating}
          placeholder="Ex.: Informações relevantes discutidas, pendências apontadas, contexto da reunião."
          aria-invalid={Boolean(errorFor("notes")) || undefined}
          aria-describedby={
            errorFor("notes") ? "minute-notes-error minute-notes-count" : "minute-notes-count"
          }
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          {errorFor("notes") ? (
            <p id="minute-notes-error" role="alert" className="text-sm text-destructive-strong">
              {errorFor("notes")}
            </p>
          ) : (
            <span />
          )}
          <p id="minute-notes-count" className="text-xs text-muted-foreground">
            {notes.length}/{MINUTE_NOTES_MAX_CHARS}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-xs text-muted-foreground">
          {usage
            ? `Gerações: ${usage.userUsedHour}/${usage.userLimitHour} nesta hora · ${usage.orgUsedMonth}/${usage.orgLimitMonth} neste mês`
            : null}
        </p>
        <Button type="submit" disabled={!canSubmit} className="h-11 sm:h-10">
          <Sparkles className="size-4" aria-hidden="true" />
          {isGenerating ? "Gerando ata..." : (submitLabel ?? "Gerar ata")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        A ata gerada terá até {MINUTE_BODY_MAX_CHARS.toLocaleString("pt-BR")} caracteres no corpo e
        ficará sujeita à sua revisão e aprovação explícita. A IA usa somente as informações
        fornecidas e não consulta documentos do condomínio.
      </p>
    </form>
  );
}
