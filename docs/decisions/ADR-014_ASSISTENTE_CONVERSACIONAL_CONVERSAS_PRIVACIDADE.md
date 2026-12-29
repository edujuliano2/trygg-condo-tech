# ADR-014 — Assistente conversacional: conversas e mensagens privadas por usuário, citações e histórico (D-19/D-21)

**Status:** ✅ **APROVADO** pelo Product Owner em 29/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_3_v1.0.md`
**Data:** 29/12/2026
**Incremento:** 3 — Assistente de IA e Busca Documental (RAG)
**Decisores:** Engineer (proposta); validação: Product Owner
**Referências:** PRD v1.0 §5.5, §6, §8, §9, §11, §16.5; `docs/product/REQUISITOS_INCREMENTO_3_ASSISTENTE_IA.md` v1.0 (APPROVED); D-18, D-19, D-20, D-21, D-22; ADR-004, ADR-006, ADR-008, ADR-009; `docs/architecture/PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md` §3.3, §4.3, §9; ADR-012; ADR-013

## Contexto

D-19 determina que conversas e mensagens sejam persistidas por condomínio e **privadas do usuário que as criou** (outros membros da organização não visualizam), com exclusão das próprias conversas pelo usuário. D-21 mantém o histórico indefinidamente no MVP com exclusão manual, deixando a política formal de retenção (PRD §16.5 / PL-09) para antes de produção com dados reais. RF-03/RF-05/RF-10/RF-12 exigem histórico e citações acessíveis (documento, trecho/página e link seguro de download). O banco atual (verificado em 29/12/2026) não possui `conversations`, `messages` nem `ai_usage`.

## Decisão

### 1. Modelo de dados (`public.conversations` e `public.messages`)

- **`public.conversations`:** `id uuid` PK; `condominium_id uuid NOT NULL REFERENCES condominiums(id) ON DELETE CASCADE`; `user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES users(id) ON DELETE CASCADE`; `title text NOT NULL DEFAULT 'Nova conversa' CHECK (char_length(btrim(title)) BETWEEN 1 AND 120)`; `created_at`; `updated_at` (trigger `set_updated_at` existente; atualizado ao inserir mensagens). Índice `(condominium_id, user_id, updated_at DESC)`.
- **`public.messages`:** `id uuid` PK; `conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE`; `role text CHECK (role IN ('user','assistant'))`; `content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 12000)`; `citations jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(citations) = 'array')`; `model text` (≤100); `input_tokens`/`output_tokens` (inteiros ≥0, opcionais, cópia de exibição — o registro oficial de consumo é `ai_usage`); `created_at`. Índice `(conversation_id, created_at ASC, id ASC)`. Mensagens são **imutáveis** (sem UPDATE/DELETE para clientes; removidas por cascade da conversa).
- **Título da conversa:** definido na criação como a primeira pergunta truncada em 80 caracteres (texto do usuário); nenhum título gerado por IA neste incremento.
- **Citações (snapshot):** `jsonb` array de `{ index, document_id, document_title, page_number, chunk_index, excerpt }` (trecho curto ≤300 caracteres, sem URL/token); permite exibir a fonte mesmo após reindexação/substituição; o link de download é gerado sob demanda via Server Action existente (URL assinada de 60 s, D-12) apenas se o documento ainda existir e o usuário tiver acesso; caso contrário, a fonte é exibida como indisponível.

### 2. RLS, grants e privacidade (D-19)

- **`conversations`:** RLS habilitada; policies `SELECT`, `INSERT`, `UPDATE`, `DELETE` para `authenticated` com `user_id = auth.uid() AND public.is_condominium_member(condominium_id)` (USING e WITH CHECK). Grants: `SELECT`; `INSERT (condominium_id, title)` (`user_id`/datas por default); `UPDATE (title)`; `DELETE`; sem privilégios para `anon`.
- **`messages`:** RLS habilitada; policies `SELECT`/`INSERT` para `authenticated` exigindo `EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.user_id = auth.uid() AND public.is_condominium_member(c.condominium_id))`; sem `UPDATE`/`DELETE` para clientes; grants `SELECT` e `INSERT (conversation_id, role, content, citations, model, input_tokens, output_tokens)`; sem `anon`.
- **Isolamento no servidor:** todas as consultas/ações escopam por `user_id = auth.uid()` (implícito na RLS) + `condominium_id` da organização do contexto; acesso a conversa de outro usuário/organização → resposta genérica (“Conversa não encontrada.”) + auditoria `security.access_denied` (ER-06); páginas inexistentes/negadas usam `notFound()` genérico.
- **Exclusão pelo usuário:** botão “Excluir conversa” com confirmação inline acessível (padrão do Incremento 2); `DELETE` da conversa remove mensagens por cascade; some do histórico; sem acesso residual.
- **Retenção (D-21):** histórico mantido indefinidamente no MVP; exclusão manual pelo usuário; política formal de retenção (PL-09) permanece pendência do PO antes de produção com dados reais.

### 3. Contexto e histórico

- O histórico enviado ao modelo é limitado às **últimas 10 mensagens** da conversa (D-20), em ordem cronológica, excluindo a pergunta atual; mensagens do histórico são tratadas como contexto conversacional, não como instruções de sistema (ADR-013).
- A recuperação vetorial usa apenas a pergunta atual (não há re-recuperação por mensagens antigas) — limitação aceita no MVP; perguntas de acompanhamento simples funcionam pelo histórico; acompanhamentos que dependem de re-recuperação podem ser melhorados em evolução futura.
- Histórico na UI: lista de conversas do próprio usuário no condomínio (ordenada por `updated_at DESC`), abertura por `?conversa=<uuid>`, continuação da conversa na mesma thread; “Nova conversa” limpa a seleção.

### 4. UI/UX (ADR-009)

- Rota `/condominios/[id]/assistente` (protegida por `/condominios` no proxy e `getAuthContext`): cabeçalho, aviso de transparência de IA, histórico lateral (desktop) / empilhado (mobile), área de mensagens, citações por resposta (`<ol>` numerada; `<details>` para trecho; botão “Abrir documento” via download seguro), compositor com contador (≤2.000 caracteres), estados de carregando/vazio/sem documentos indexados/gerando/erro com retry/limite/sucesso, indicador de consumo (Should), acessibilidade (labels, foco, teclado, `aria-live`/`aria-busy`, contraste) e responsividade mobile-first.
- Componentes reutilizam `Button`, `Card`, `Alert`, `Textarea`, `DocumentDownloadButton` e tokens existentes; sem novas dependências de UI; sem white-label (Fase 7).
- Citações clicáveis/expansíveis e legíveis por teclado (RF-10/RF-12 Should quando aplicável).

### 5. Alternativas consideradas

| Alternativa | Prós | Contras | Decisão |
|---|---|---|---|
| `conversations`/`messages` com RLS privada por usuário | Alinhado a D-19/D-21; isolamento no banco; simples | Histórico não compartilhado (proposital) | **Adotada** |
| Conversas visíveis a toda a organização | Colaboração | Contraria D-19 (privadas do criador) | Rejeitada |
| Conversas só no navegador (`localStorage`) | Sem persistência no banco | Contraria RF-05/D-19/D-21; sem histórico multi-dispositivo; risco de dados locais | Rejeitada |
| Compartilhar `messages` com `user_id` denormalizado | Consulta direta | Duplicação/risco de inconsistência; RLS via conversa é suficiente | Rejeitada (deriva da conversa) |
| Guardar URL assinada nas citações | Menos chamadas | URL expira em 60 s e não deve ser persistida (D-12/ADR-010) | Rejeitada (snapshot sem URL + download sob demanda) |
| Streaming (Should) neste incremento | UX progressiva | Complexidade adicional; item Should | Fora deste incremento |

### 6. Consequências

- Novas tabelas e policies via migration aplicada pelo MCP `supabase-condo` (ADR-008); 0 conversas existentes (tabelas novas).
- Histórico cresce sem retenção automática (D-21/PL-09); exclusão manual disponível.
- Citações permanecem exibíveis mesmo se o documento for substituído/excluído; o download só é possível enquanto o documento existir e o usuário tiver acesso (senão, aviso de fonte indisponível).
- O contexto de conversa é limitado (10 mensagens) e a recuperação é feita por pergunta — comportamento documentado.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Acesso a conversa/mensagens de outro usuário/org | RLS por `user_id + is_condominium_member`; policies em `messages` via EXISTS na conversa; escopo no servidor; negativa genérica + auditoria; testes T3 |
| Exposição de conteúdo em logs/auditoria | Conteúdo apenas em `messages`; `audit_logs`/logs/`ai_usage` sem conteúdo |
| Citações com URL/token persistidos | Snapshot sem URL; download sob demanda (60 s) |
| Retenção indefinida (LGPD) | D-21 + PL-09; exclusão manual; coleta mínima |
| Citações apontando para documento removido | Snapshot exibível + aviso de indisponibilidade no download |
| Histórico extenso degradando UX | Lista ordenada por atualização; paginação/limite de exibição pode ser adicionado sem migration |

## Referências

- `docs/product/REQUISITOS_INCREMENTO_3_ASSISTENTE_IA.md` v1.0 (APPROVED)
- `workspace/approvals/APROVACAO_REQUISITOS_INCREMENTO_3_ASSISTENTE_IA_v1.0.md`
- `docs/architecture/PLANO_TECNICO_INCREMENTO_3_ASSISTENTE_IA.md` (v1.0 PROPOSTO)
- ADR-004, ADR-006, ADR-008, ADR-009, ADR-010; ADR-012; ADR-013
