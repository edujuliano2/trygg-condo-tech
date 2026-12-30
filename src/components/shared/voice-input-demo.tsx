"use client";

import { useState } from "react";

import { VoiceInput } from "@/components/shared/voice-input";
import { Label } from "@/components/ui/label";

export function VoiceInputDemo() {
  const [text, setText] = useState("");

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="demo-voice-input">Descrição de exemplo</Label>
        <VoiceInput
          id="demo-voice-input"
          value={text}
          onChange={setText}
          maxLength={500}
          condominiumId="demo"
          label="campo de exemplo"
          rows={3}
          placeholder="Use o microfone para simular o ditado (modo demonstração, sem rede)."
          demoMode
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Demonstração visual em <code className="font-mono">demoMode</code>: a gravação e a
        transcrição são simuladas localmente, sem microfone, rede ou consumo de limites. Nos campos
        reais, o áudio é enviado ao endpoint autenticado, transcrito em pt-BR e inserido editável no
        campo, sem envio automático do formulário.
      </p>
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        <li>
          Elegível somente em campos de texto livre multilinha (pergunta do Assistente,
          solicitação/corpo de Comunicado, deliberações/notas/corpo de Ata, descrição de Tarefa e
          descrição de Documento).
        </li>
        <li>
          Estados acessíveis: ocioso, gravando (timer, parar, cancelar), transcrevendo, sucesso e
          erro; consentimento no primeiro uso por navegador; alvos ≥44px.
        </li>
        <li>Não usar em senha, e-mail, OTP, datas, selects, filtros/buscas, números ou títulos.</li>
      </ul>
    </div>
  );
}
