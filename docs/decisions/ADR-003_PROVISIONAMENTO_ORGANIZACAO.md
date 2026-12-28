# ADR-003 — Provisionamento transacional da organização inicial no cadastro (D-01)

**Status:** ✅ **APROVADO** pelo Product Owner em 28/12/2026 — ver `workspace/approvals/APROVACAO_PLANO_TECNICO_INCREMENTO_1_FUNDACAO_v1.0.md`
**Data:** 28/12/2026
**Incremento:** 1
**Referências:** D-01; RF-01, RF-05; RN-02; US-01 (incluindo cenário “Falha no provisionamento da organização”); ER-10; RI-05

## Contexto

D-01 determina que, ao concluir o cadastro, o sistema crie automaticamente uma organização inicial e vincule o usuário como `owner`. O requisito ER-10 exige que uma falha no provisionamento não deixe usuário sem associação válida e permita nova tentativa. O Supabase Auth cria o registro em `auth.users`; precisamos garantir atomicidade entre a criação da conta e a criação de `public.users`, `public.organizations` e `public.organization_members`.

## Alternativas consideradas

### Opção A — Trigger `AFTER INSERT` em `auth.users` (banco)

`public.handle_new_user()` (`SECURITY DEFINER`, `SET search_path = ''`) executa na mesma transação do `INSERT` em `auth.users` feito pelo GoTrue:

1. insere `public.users (id, full_name, email)`;
2. insere `public.organizations (name, created_by)` e captura `id`;
3. insere `public.organization_members (organization_id, user_id, role='owner')`;
4. insere evento de auditoria `auth.signup` em `public.audit_logs`.

| Prós | Contras |
|---|---|
| Atomicidade real: qualquer falha reverte o `INSERT` em `auth.users` (sem conta órfã) | Erro chega ao cliente como mensagem genérica do GoTrue (“Database error saving new user”), exigindo mapeamento para ER-10 |
| Independe de rota/fluxo: cobre cadastro pela aplicação e qualquer criação futura via Admin API | Lógica de negócio no banco, menos visível no código da aplicação |
| Auditoria de cadastro garantida na mesma transação | Requer testes de banco (pgTAP) para validar |
| Sem uso de `service_role` no cadastro | Provisionamento ocorre antes da confirmação de e-mail (org existe para usuário não confirmado; limpeza de não confirmados fica para política de retenção) |

### Opção B — Fluxo de servidor (Server Action + RPC) com compensação

Server Action chama `auth.signUp` (cliente anônimo) e, em seguida, uma RPC `provision_initial_organization` via `service_role`; em caso de falha, tenta `auth.admin.deleteUser` como compensação.

| Prós | Contras |
|---|---|
| Lógica visível em TypeScript | Não é atômico: falha entre o cadastro e o provisionamento deixa conta sem organização até a compensação |
| Permite mensagem de erro específica | Compensação pode falhar (rede, indisponibilidade), deixando órfão; exige rotina de reconciliação |
| | Usa `service_role` em fluxo público de cadastro; mais superfície de risco |
| | Depende de sessão/chamada autenticada para RLS ou de chave administrativa |

### Opção C — Híbrida (trigger cria apenas `public.users`; provisionamento em RPC separada)

| Prós | Contras |
|---|---|
| Perfil sempre criado | Mesmos riscos de atomicidade da Opção B para organização/membership |
| | Complexidade desnecessária para o requisito |

## Decisão

**Adotar a Opção A — trigger em `auth.users`.** É a única que atende literalmente a ER-10 (“o cadastro não pode resultar em usuário sem associação válida”) sem compensação frágil, e mantém o cadastro livre de `service_role`.

### Detalhamento da função (proposta)

```sql
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_org_id uuid;
begin
  v_full_name := left(
    coalesce(
      nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
      split_part(new.email, '@', 1)
    ),
    150
  );

  insert into public.users (id, full_name, email)
  values (new.id, v_full_name, new.email);

  insert into public.organizations (name, created_by)
  values (v_full_name, new.id)
  returning id into v_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, new.id, 'owner');

  insert into public.audit_logs
    (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
  values
    (new.id, v_org_id, 'auth.signup', 'user', new.id,
     jsonb_build_object('role', 'owner'));

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
```

- Nome inicial da organização: derivado de `full_name` enviado no cadastro (`options.data.full_name`); fallback para prefixo do e-mail se ausente. Ajuste posterior do nome da organização está fora deste incremento (D-01).
- `full_name` limitado a 150 caracteres via `left()`; a aplicação também valida e rejeita antes (ER-02/ER-08 de perfil).
- A aplicação envia `full_name` obrigatório no cadastro (validado por Zod); o fallback no banco é apenas defensivo.
- A função é `SECURITY DEFINER` com `search_path = ''`; `EXECUTE` revogado de `PUBLIC`, `anon` e `authenticated`.
- Se o trigger lançar exceção, o GoTrue retorna erro; a aplicação mapeia para mensagem genérica de ER-10 (“Não foi possível concluir o cadastro. Tente novamente.”) e registra o detalhe no Sentry. Como a transação foi revertida, não há usuário criado e o visitante pode tentar novamente.

### Ponto de atenção: confirmação de e-mail no cadastro

- Se a confirmação de e-mail estiver habilitada (recomendado — ADR-005), o trigger ainda cria usuário/organização/membership no momento do `signUp`; o login só é liberado após confirmação do e-mail. A conta não confirmada não acessa a aplicação.
- Alternativa (não recomendada): provisionar somente após confirmação, o que introduziria fluxo não transacional e tempo de espera; ou desabilitar confirmação de e-mail no cadastro, decisão de produto a validar com o PO (ver plano técnico §11).

### Mecanismo de teste do cenário de falha (ER-10)

- Teste pgTAP em transação local: criar temporariamente um trigger/constraint que force erro em `public.organization_members` (ou `public.organizations`) dentro da transação de teste; executar `INSERT INTO auth.users`; afirmar que o comando falha e que nenhuma linha foi criada em `auth.users`, `public.users`, `public.organizations`, `public.organization_members` ou `public.audit_logs`; executar `ROLLBACK`. Sem hook de teste no código de produção.
- Teste de integração/E2E: tentar novo cadastro após o erro (em condição normal) e confirmar sucesso, demonstrando a “nova tentativa”.

## Consequências

- Cadastro atômico e simples para a aplicação; sem rotina de compensação ou reconciliação neste incremento.
- Erros de provisionamento são genéricos para o usuário e detalhados apenas em logs/Sentry (sem expor estrutura interna).
- Usuários não confirmados podem existir com organização já criada; a política de expurgo de contas não confirmadas deve ser definida antes de produção (PRD §16.6 / DEP-10).
- Futuras alterações no fluxo de cadastro (ex.: convite para organização existente) deverão reavaliar o trigger para não criar organização automática quando o usuário já foi convidado — decisão futura, fora deste incremento.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Falha no trigger gerar erro opaco | Mapear erro do `signUp` para mensagem ER-10; capturar detalhe no Sentry; log estruturado |
| Massa de contas não confirmadas com organização | Documentar dependência de política de retenção; monitorar contagens |
| Trigger executar em contexto inesperado (ex.: Admin API criando usuário) | Comportamento desejado (todo usuário tem organização); `search_path` seguro; fallback de nome |
| Alteração futura no schema `auth` | Testes de provisionamento no CI a cada PR; monitoramento pós-deploy |
