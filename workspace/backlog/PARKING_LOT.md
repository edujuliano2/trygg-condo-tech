# Parking Lot — itens adiados (não bloqueiam o avanço do projeto)

**Produto:** Síndico Assistente IA — Trygg Condo Tech
**Data de abertura:** 29/12/2026
**Responsável:** Product Manager (registro); execução conforme dono indicado
**Status:** ativo — itens adiados por decisão do Product Owner (“vamos voltar nesses pontos depois”)

> **Natureza deste documento:** este arquivo é um *parking lot* — lista de pendências conhecidas e adiadas deliberadamente. Não é escopo aprovado, não é priorizado e não autoriza implementação. Quando um item for retomado, ele deve seguir o fluxo normal de aprovação (requisitos/ADR e autorização explícita do PO).

## Itens adiados

| ID | Item | Origem | Por que está adiado | Bloqueia o projeto? | Próximo passo / dono |
|---|---|---|---|---|---|
| PL-01 | Provisionar **Sentry** (projeto + `NEXT_PUBLIC_SENTRY_DSN`/`SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` na Vercel/CI) e comprovar envio real + source maps | E6 / V-09 | Depende de criar projeto/credenciais no Sentry (acesso do PO) | Não (integração já preparada e inativa sem DSN) | PO cria projeto/DSN → Engineer configura Vercel e valida |
| PL-02 | Habilitar jobs condicionais do CI **`database` (Supabase local/pgTAP)** e **`e2e` (Playwright)** — variáveis `ENABLE_SUPABASE_LOCAL_TESTS`/`ENABLE_E2E` | E6 / ADR-007 | Falta validar `supabase/config.toml`/pgTAP no runner e criar suíte E2E com Inbucket/Mailpit | Não (job `quality` roda e passa) | Engineer prepara config/testes → PO autoriza habilitar |
| PL-03 | Suíte **E2E Playwright** e validação visual/acessibilidade em navegador | E6 / E3–E5 | Sem browsers/Inbucket acessíveis no ambiente de desenvolvimento atual | Não (fluxos cobertos por unitários/jsdom + integração SQL) | Engineer cria suíte → PO valida homologação |
| PL-04 | Confirmar/configurar **V-02 — política de senha** (e proteção de senhas vazadas) no Supabase Auth | E6 / V-02 | Configuração não exposta pelo MCP/API acessível; depende do EasyPanel | Não (validação de senha no app já aplica a regra mínima) | PO configura no EasyPanel/Supabase Auth e confirma |
| PL-05 | Confirmar/configurar **V-03 — Secure Email Change** no Supabase Auth | E6 / V-03 | Idem PL-04 | Não | PO configura no EasyPanel/Supabase Auth e confirma |
| PL-06 | **Rotacionar chaves** do Supabase (`service_role`/`anon`/JWT secret) e atualizar `SUPABASE_SERVICE_ROLE_KEY` na Vercel | Recomendação de segurança (chave compartilhada em chat) | Não urgente para o teste; requer janela de manutenção/atualização de variáveis | Não | PO rotaciona no EasyPanel → informa novo valor para atualizar a Vercel |
| PL-07 | **CSP restritiva** (Content-Security-Policy) | E6 (sugestão técnica) | Pode exigir ajustes finos de nonces/domínios e testes; não é requisito do Incremento 1 | Não | Registrar na E6 futura/homologação; Engineer propõe política |
| PL-08 | Corrigir autenticação do `pg-meta`/`supabase_read_only_user` no stack Supabase (ferramentas MCP `list_tables`/`list_extensions` falham) | E3–E6 (observado) | Problema no stack self-hosted; não impede o uso via `execute_sql` | Não | PO/administrador do stack corrige a senha da role no pg-meta |
| PL-09 | **Política de retenção/exclusão LGPD** de `audit_logs`, contas não confirmadas e dados pessoais | V-07 / PRD §16.5 | Requer definição produto/jurídico; bloqueia apenas produção real com dados de titulares | Não (bloqueia go-live com dados reais) | PM/PO definem política antes de produção |
| PL-10 | **SMTP de produção** (domínio remetente definitivo/entrega) | V-06 | Mailgun já configurado para o ambiente atual; ajustes finais de produção quando houver domínio definitivo | Não | PO valida domínio/limites do Mailgun na homologação |
| PL-11 | **Deploy de produção** no Vercel + variáveis de ambiente (concluído em 29/12/2026) | V-09/V-13 | — | — | **Concluído** — registrar apenas como histórico; manter monitoramento de redeploys |
| PL-12 | **Antivírus/scan de malware** em uploads de documentos | Incremento 2 / D-13 | Explicitamente fora do escopo do Incremento 2 (validação de extensão/MIME/magic bytes apenas) | Não | Avaliar provedor/estratégia em incremento futuro |
| PL-13 | **Limpeza periódica de objetos órfãos** no bucket de documentos (uploads abandonados/falha de remoção) | Incremento 2 / ADR-010/011 | Não bloqueia o incremento; objetos permanecem privados e sem referência | Não | Engineer propõe rotina/processo operacional em entrega futura |
| PL-14 | **Entrada por voz (ditado) em campos de texto livre** — componente reutilizável `VoiceInput` (microfone no campo) para Assistente IA, solicitação/edição de Comunicado, notas/deliberações/corpo de Atas, descrição de Tarefa e descrição de Documento; **não** aplicar em senha, e-mail, OTP, datas, selects, filtros/buscas/números. Captura `MediaRecorder` → endpoint autenticado → transcrição OpenAI (`gpt-4o-mini-transcribe` via `OPENAI_TRANSCRIBE_MODEL`; `whisper-1` alternativa; pt-BR) → texto editável no campo; **não armazenar áudio**; aviso/consentimento LGPD; consumo em `ai_usage` (`kind='transcription'`) com limites configuráveis (20/h/usuário; 300 min/mês/org); digitação sempre alternativa; estados acessíveis e mobile-first | Avaliação do PO em 30/12/2026 (opção A: incremento transversal após o Incremento 5) | **Concluído em 30/12/2026** — entregue no Incremento 6 (requisitos v1.0 `REQUISITOS_INCREMENTO_6_ENTRADA_POR_VOZ.md`, D-62 a D-70, ADR-020): migration aditiva `ai_usage`/RPCs, endpoint `POST /api/transcriptions`, componente `VoiceInput`, consentimento e integração nos campos elegíveis; deploy de produção Vercel `READY` (`dpl_ADBuhQC6viTLn98kC9GywLveacUy`) | Não | — |

## Itens futuros do roadmap (não são parking lot)
As próximas fases do produto (gestão documental, assistente IA, gerador de comunicados, atas/tarefas, WhatsApp, white-label/piloto) seguem o roadmap do PRD §13 e entram pelo fluxo normal de requisitos/priorização — ver `docs/product/PRD_SINDICO_ASSISTENTE_IA.md`.

## Regras
- Retomar um item exige decisão do PO e, quando envolver requisito/arquitetura, registro em `docs/product/` / `docs/decisions/`.
- Itens concluídos devem ser marcados como **Concluído** com data, sem remover o histórico.
