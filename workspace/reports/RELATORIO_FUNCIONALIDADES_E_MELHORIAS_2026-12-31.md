# Relatório — Funcionalidades do CONDO e sugestões de melhoria

**Solicitante:** Diretor Executivo (via WhatsApp, 31/12/2026)
**Elaborado por:** Office Manager (OM) — Trygg AI Squad
**Produto:** Síndico Assistente IA — Trygg Condo Tech (CONDO)
**Produção:** https://trygg-condo-tech.vercel.app

## 1. Funcionalidades já entregues (em produção)

### 1.1 Conta, autenticação e multi-tenant
- Cadastro de síndico com e-mail/senha, confirmação de e-mail (SMTP Mailgun), login, logout, recuperação/redefinição de senha.
- Sessão segura (cookies HttpOnly/SSR, `proxy.ts`), proteção de todas as rotas.
- Organização criada automaticamente no cadastro (usuário `owner`), papéis `owner`/`member`, isolamento multi-tenant por RLS no banco.
- Perfil: nome, e-mail (alteração com confirmação/Secure Email Change), senha (com reautenticação), aviso de e-mail pendente.

### 1.2 Condomínios
- Listar, cadastrar, consultar detalhes e editar condomínios (nome obrigatório e único por organização, case-insensitive; endereço opcional).
- Contexto do condomínio com abas (Visão geral · Documentos · Assistente IA · Comunicados · Atas e reuniões · Tarefas).

### 1.3 Gestão documental (com IA)
- Upload direto e seguro (bucket privado, limite 20 MB/arquivo, 5 GiB/org; PDF, DOCX, XLSX, PPTX, TXT, PNG, JPG).
- Listagem/busca/filtro, detalhe, download por URL assinada (60 s), substituição e exclusão.
- Indexação automática para IA (PDF, DOCX, TXT): extração, chunks, embeddings (pgvector), estados (pendente/indexando/indexado/falha/não indexado) e nova tentativa.

### 1.4 Assistente IA (RAG)
- Chat por condomínio com respostas fundamentadas **somente nos documentos indexados** daquele condomínio, com citações (documento/página, “Abrir documento”).
- Abstenção explícita quando não encontra base; histórico de conversas privado por usuário (criar/excluir); limites (20 perguntas/h/usuário; 300/mês/org); consumo registrado (`ai_usage`); auditoria.

### 1.5 Gerador de Comunicados
- Solicitação em linguagem natural; assunto sugerido/editável; geração por IA com uso opcional de documentos indexados como contexto (com fontes), lacunas `[A CONFIRMAR: …]`, aviso de tema sensível.
- Edição, novas versões por IA (versões preservadas), fluxo rascunho → aprovado (aprovação explícita com autor/data), histórico com busca/filtros, cópia e impressão/PDF (cabeçalho com condomínio e síndico), exclusão com auditoria; limites 10/h/usuário e 100/mês/org.

### 1.6 Gerador de Atas
- Formulário estruturado (tipo de reunião, data, hora/local, participantes, pautas, deliberações, notas).
- Geração de ata estruturada por IA (sem inventar participantes/votações/decisões, lacunas `[A CONFIRMAR: …]`), edição, versões, aprovação explícita, histórico com filtros, cópia/impressão-PDF; limites 5/h/usuário e 50/mês/org.

### 1.7 Tarefas e pendências
- CRUD por condomínio: título, descrição, prazo, prioridade (baixa/média/alta), status (pendente/em andamento/concluída com `completed_at`).
- Visões Pendentes / Atrasadas / Concluídas, filtro por prioridade, busca, ordenação, paginação; concluir/reabrir rápido; exclusão; concorrência otimista; auditoria.

### 1.8 Entrada por voz (ditado)
- Botão de microfone nos campos de texto livre (Assistente, Comunicados, Atas, descrição de Tarefa/Documento): transcrição OpenAI em pt-BR inserida de forma editável, consentimento LGPD no 1º uso, áudio não armazenado, limites (20 transcrições/h/usuário; 300 min/mês/org), digitação sempre alternativa.

### 1.9 Painel, navegação e design system
- Painel com indicadores reais (condomínios, documentos/indexados, uso de IA, comunicados, tarefas pendentes/atrasadas), ações rápidas e condomínios recentes.
- Shell premium: sidebar no desktop, topbar com seletor de condomínio e menu do usuário, bottom nav + drawer no mobile; itens ainda não implementados exibidos como “Em breve”.
- Design System (tokens semânticos, Geist/Inter/Geist Mono, componentes acessíveis, rota interna `/design-system`, marca “Síndico Assistente IA”); base white-label preparada (tokens por organização).
- Qualidade/segurança: 500+ testes unitários, E2E com Playwright, CI GitHub Actions, headers de segurança (HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy), auditoria de eventos e `ai_usage`, Sentry preparado (falta DSN).
- Governança/OM: canal WhatsApp do OM via API W-API + n8n, relatórios/ADRs/requisitos/approvals versionados.

## 2. Sugestões de melhorias (priorizadas)

### 2.1 Curto prazo ( rápido, alto impacto )
1. **Central de atividades real no painel** — feed com eventos de auditoria (uploads, aprovações, perguntas, tarefas) e alertas (indexação com falha, tarefas atrasadas, e-mails pendentes).
2. **Visão global de Tarefas** (todos os condomínios) e calendário de prazos, mantendo a visão por condomínio.
3. **Exportação DOCX** para comunicados e atas + modelos/templates personalizáveis (ex.: aviso de manutenção, obra, assembleia).
4. **Aprovar comunicado/ata gerando automaticamente um PDF no acervo de Documentos** (reaproveitando Storage/gestão documental já existente).
5. **Melhorias do Assistente**: streaming da resposta, sugestões de perguntas de acompanhamento, feedback (útil/não útil), filtro por documento e exportar/copiar conversa.
6. **Links entre módulos**: transformar “decisões” de uma ata em tarefas com um clique; referenciar documentos em comunicados; abrir o documento citado em nova aba.
7. **Onboarding e ajuda**: tour guiado no primeiro acesso, dados de exemplo, central de ajuda e textos de apoio nos estados vazios.
8. **Correção operacional de segurança**: rotacionar as chaves expostas em chat (W-API, OpenAI, `service_role`) e ativar Sentry (DSN) e CSP.

### 2.2 Médio prazo
9. **White-label (Fase 7)**: configuração por organização (nome, logotipo, cores, favicon) aplicada à interface, PDFs e e-mails — base já preparada no design system.
10. **WhatsApp como funcionalidade do produto (Fase 6/PL-15)**: assistente no WhatsApp, consultas de tarefas e envio de comunicados aprovados (hoje só há o canal interno do OM).
11. **Documentos**: versão/histórico de arquivos, categorias/tags, pré-visualização no navegador, OCR para PDFs escaneados e indexação de XLSX/PPTX; antivírus no upload (PL-12) e limpeza de órfãos (PL-13).
12. **Tarefas**: responsável (outros membros), comentários, anexos, subtarefas, recorrência, lembretes/notificações e visualização kanban.
13. **Notificações e lembretes**: e-mail/WhatsApp para tarefas vencendo, atas/comunicados aguardando aprovação e falhas de indexação.
14. **Equipe e permissões**: convites/gestão de membros, papéis adicionais e configurações da organização.
15. **Relatórios gerenciais**: exportar indicadores mensais (documentos, perguntas à IA, comunicados, tarefas), consumo/custo de IA por condomínio e visão multi-condomínio.
16. **Qualidade/observabilidade**: habilitar CI `database`/E2E autenticado (PL-02/03), Sentry com scrubbing, métricas de disponibilidade e testes de carga.

### 2.3 Estruturantes / governança
17. **LGPD/DPA (PL-09)**: política formal de retenção/exclusão, consentimentos e contratos de operador (OpenAI/Mailgun/W-API) antes de dados reais em produção.
18. **Backup e recuperação do Supabase self-hosted** + monitoramento de saúde; revisão de papéis/índices (avisos de performance do banco).
19. **Feedback estruturado de usuários-piloto** (Fase 7) para priorizar o roadmap com uso real.
20. **Acessibilidade formal (Q-22)** e revisão de UX em iOS/Safari (upload e ditado).

## 3. Riscos/pendências imediatas
- **Segredos compartilhados em chat** (W-API/OpenAI/Supabase) — rotacionar e atualizar Vercel/`.env.local`.
- **LGPD/DPA** antes de go-live com dados reais (PL-09).
- **Sentry/source maps** sem DSN (PL-01); **E2E autenticado/CI avançado** pendentes (PL-02/03).
- **Fases 6 e 7** (WhatsApp produto e white-label/piloto) em parking lot (PL-15/PL-16).
- Mensagens do canal OM ficam nas execuções do n8n (sem persistência de longo prazo dedicada).
- `pg-meta`/`supabase_read_only_user` com senha divergente (PL-08) e CSP restritiva (PL-07).
