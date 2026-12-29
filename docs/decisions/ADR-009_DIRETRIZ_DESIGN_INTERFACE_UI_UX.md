# ADR-009 — Responsabilidade de design de interface (UI/UX) do Engineer e diretrizes de front-end

**Status:** ✅ **APROVADO** — diretriz do Product Owner em 29/12/2026
**Data:** 29/12/2026
**Incremento:** 1 — Fundação, autenticação, multi-tenant e cadastro de condomínios
**Decisores:** Product Owner (diretriz); Engineer (operacionalização); PM (registro)
**Referências:** PRD v1.0 §6 (RNF-03 responsividade), §5.3 (identidade visual/white-label — Fase 7), Q-22; `REQUISITOS_INCREMENTO_1_FUNDACAO.md` RNF-03; ADR-001; `.opencode/agents/engineer.md` §5.1; `AGENTS.md`

## Contexto

O Product Owner solicitou em 29/12/2026 que o agente Engineer também tenha capacidade de designer, para que todo o front-end seja construído de forma correta e moderna. Até então, `engineer.md` tratava o Engineer apenas como responsável por arquitetura, desenvolvimento, testes e manutenção, sem diretrizes formais de design de interface. O PRD exige interface responsiva e experiência adequada em dispositivos móveis (§6, RNF-03), mas não define requisito formal de acessibilidade (Q-22) nem regras de white-label aplicáveis a este incremento (Fase 7; pendência DEP-06/DEP-07).

## Decisão

1. O Engineer passa a ser também **responsável pelo design de interface (UI/UX)** de todo o front-end do projeto, dentro do escopo aprovado — registrado em `.opencode/agents/engineer.md` §1, §5.1 e na descrição do agente, e refletido em `AGENTS.md` (papel do Engineer).
2. Diretrizes obrigatórias de UI/UX (detalhadas em `engineer.md` §5.1):
   - Base em Tailwind CSS + shadcn/ui + componentes de `src/components/ui/*`, reutilizando antes de criar;
   - design tokens centralizados (cores, tipografia, espaçamento, raios, sombras, estados);
   - consistência de layout/navegação/feedback entre telas;
   - tema neutro e profissional da plataforma neste incremento (white-label do síndico é Fase 7 — não implementar no Incremento 1);
   - responsividade mobile-first com validação em larguras comuns (ex.: 360px, 768px, 1280px), conforme RNF-03;
   - acessibilidade como boa prática técnica, usando WCAG 2.1 AA como referência (sem transformar em requisito formal de produto, que depende de decisão do PO — Q-22);
   - estados obrigatórios: carregamento, vazio, erro, sucesso e submetendo/desabilitado;
   - formulários com validação inline, mensagens em pt-BR, foco no primeiro campo inválido e prevenção de duplo envio;
   - validação visual antes de declarar UI pronta, com evidências no relatório de entrega (ou limitação registrada quando o ambiente não permitir);
   - decisões de design relevantes registradas no relatório de entrega (e em ADR se afetarem arquitetura).
3. O Engineer pode propor melhorias visuais/UX, mas não pode ampliar escopo nem decidir fluxos, telas ou conteúdo — decisões de produto continuam exclusivas do Product Owner.

## Consequências

- Toda entrega com interface (E4 perfil, E5 condomínios e entregas futuras) deve comprovar aderência às diretrizes de UI/UX no relatório de entrega.
- O Incremento 1 mantém escopo inalterado: sem white-label e sem requisito formal de acessibilidade; as diretrizes de acessibilidade entram como prática técnica de qualidade.
- `engineer.md` passa a incluir a responsabilidade de design; `AGENTS.md` foi ajustado apenas na descrição do papel do Engineer (alteração autorizada pelo PO em 29/12/2026).
- Requisitos, PRD, ADRs 001–008 e demais approvals permanecem inalterados.
