"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";

import { MinuteForm } from "@/components/minutes/minute-form";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { MinuteStructuredInput, MinuteUsageSummary } from "@/server/minutes/types";

interface NewMinuteVersionSheetProps {
  condominiumId: string;
  minuteId: string;
  expectedLockVersion: number;
  initialMeeting: MinuteStructuredInput;
  usage: MinuteUsageSummary | null;
}

export function NewMinuteVersionSheet({
  condominiumId,
  minuteId,
  expectedLockVersion,
  initialMeeting,
  usage,
}: NewMinuteVersionSheetProps) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-11 sm:h-10">
          <Sparkles className="size-4" aria-hidden="true" />
          Gerar nova versão por IA
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full max-w-2xl gap-0 p-0">
        <SheetHeader className="border-b border-border px-6 py-5">
          <SheetTitle>Gerar nova versão por IA</SheetTitle>
          <SheetDescription>
            A nova versão será salva como rascunho e as versões anteriores serão preservadas. Os
            dados da reunião foram pré-preenchidos e podem ser ajustados.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
          <MinuteForm
            key={`new-minute-version-${minuteId}-${expectedLockVersion}`}
            condominiumId={condominiumId}
            minuteId={minuteId}
            expectedLockVersion={expectedLockVersion}
            initialMeeting={initialMeeting}
            usage={usage}
            submitLabel="Gerar nova versão"
            onSuccess={() => setOpen(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
