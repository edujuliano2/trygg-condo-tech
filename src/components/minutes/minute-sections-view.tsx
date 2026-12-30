import { MINUTE_SECTION_LABELS } from "@/lib/minutes/constants";
import type { MinuteSections } from "@/server/minutes/types";

interface MinuteSectionsViewProps {
  sections: MinuteSections;
  compact?: boolean;
}

function SectionBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</h3>
      <div className="text-sm leading-relaxed break-words whitespace-pre-line text-foreground">
        {children}
      </div>
    </section>
  );
}

export function MinuteSectionsView({ sections, compact = false }: MinuteSectionsViewProps) {
  const participants = sections.participants.filter((item) => item.trim().length > 0);
  const agenda = sections.agenda.filter((item) => item.trim().length > 0);
  const decisions = sections.decisions.filter((item) => item.trim().length > 0);

  return (
    <div
      className={
        compact
          ? "flex flex-col gap-4"
          : "flex flex-col gap-5 rounded-md border border-border bg-background p-4"
      }
      data-slot="minute-sections-view"
    >
      <SectionBlock label={MINUTE_SECTION_LABELS.header}>
        {sections.header.trim() ? sections.header : "Não informado nesta versão."}
      </SectionBlock>

      <SectionBlock label={MINUTE_SECTION_LABELS.participants}>
        {participants.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5">
            {participants.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        ) : (
          "Não informado nesta versão."
        )}
      </SectionBlock>

      <SectionBlock label={MINUTE_SECTION_LABELS.agenda}>
        {agenda.length > 0 ? (
          <ol className="list-decimal space-y-1 pl-5">
            {agenda.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ol>
        ) : (
          "Não informado nesta versão."
        )}
      </SectionBlock>

      <SectionBlock label={MINUTE_SECTION_LABELS.deliberations}>
        {sections.deliberations.trim() ? sections.deliberations : "Não informado nesta versão."}
      </SectionBlock>

      <SectionBlock label={MINUTE_SECTION_LABELS.decisions}>
        {decisions.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5">
            {decisions.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        ) : (
          "Nenhuma decisão identificada nas informações fornecidas."
        )}
      </SectionBlock>

      <SectionBlock label={MINUTE_SECTION_LABELS.closing}>
        {sections.closing.trim() ? sections.closing : "Não informado nesta versão."}
      </SectionBlock>
    </div>
  );
}
