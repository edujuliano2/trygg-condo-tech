"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

interface PrintMinuteButtonProps {
  label?: string;
}

export function PrintMinuteButton({ label = "Imprimir / Salvar em PDF" }: PrintMinuteButtonProps) {
  return (
    <Button type="button" onClick={() => window.print()} data-print-hide className="h-11 sm:h-10">
      <Printer className="size-4" aria-hidden="true" />
      {label}
    </Button>
  );
}
