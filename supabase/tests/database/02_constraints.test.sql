-- pgTAP — 02: Constraints, índices únicos e integridade (ADR-002)
-- Execução prevista: `supabase test db` (ADR-007). Neste ambiente não há CLI/pgTAP;
-- as verificações equivalentes foram executadas via MCP `supabase-condo` (ADR-008).

begin;

select no_plan();

-- Setup: dois usuários/organizações (provisionamento via trigger)
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a@example.test', 'authenticated', 'authenticated', '{"full_name":"Org A"}'::jsonb, now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b@example.test', 'authenticated', 'authenticated', '{"full_name":"Org B"}'::jsonb, now(), now());

-- Membership duplicada
select throws_ok(
  $$
    insert into public.organization_members (organization_id, user_id, role)
    select o.id, 'aaaaaaaa-0000-4000-8000-000000000001', 'owner'
    from public.organizations o
    where o.created_by = 'aaaaaaaa-0000-4000-8000-000000000001'
    limit 1
  $$,
  '23505',
  null,
  'vínculo duplicado na mesma organização é rejeitado (23505)'
);

-- Papel inválido
select throws_ok(
  $$
    insert into public.organization_members (organization_id, user_id, role)
    select o.id, 'bbbbbbbb-0000-4000-8000-000000000001', 'admin'
    from public.organizations o
    where o.created_by = 'bbbbbbbb-0000-4000-8000-000000000001'
    limit 1
  $$,
  '23514',
  null,
  'papel fora de owner/member é rejeitado (23514)'
);

-- Nome de condomínio válido
select lives_ok(
  $$
    insert into public.condominiums (organization_id, name, address)
    select o.id, 'Bloco A', 'Rua Um, 100'
    from public.organizations o
    where o.created_by = 'aaaaaaaa-0000-4000-8000-000000000001'
  $$,
  'cadastro de condomínio válido é aceito'
);

-- Nome duplicado na mesma organização (case-insensitive e trim)
select throws_ok(
  $$
    insert into public.condominiums (organization_id, name)
    select o.id, '  bloco a  '
    from public.organizations o
    where o.created_by = 'aaaaaaaa-0000-4000-8000-000000000001'
  $$,
  '23505',
  null,
  'nome duplicado na mesma organização (caixa/espaços) é rejeitado (23505)'
);

-- Mesmo nome em outra organização é permitido
select lives_ok(
  $$
    insert into public.condominiums (organization_id, name)
    select o.id, 'Bloco A'
    from public.organizations o
    where o.created_by = 'bbbbbbbb-0000-4000-8000-000000000001'
  $$,
  'mesmo nome de condomínio em outra organização é permitido'
);

-- Nome em branco
select throws_ok(
  $$
    insert into public.condominiums (organization_id, name)
    select o.id, '   '
    from public.organizations o
    where o.created_by = 'aaaaaaaa-0000-4000-8000-000000000001'
  $$,
  '23514',
  null,
  'nome de condomínio em branco é rejeitado (23514)'
);

-- Endereço acima de 500 caracteres
select throws_ok(
  $$
    insert into public.condominiums (organization_id, name, address)
    select o.id, 'Endereço longo', repeat('x', 501)
    from public.organizations o
    where o.created_by = 'aaaaaaaa-0000-4000-8000-000000000001'
  $$,
  '23514',
  null,
  'endereço com mais de 500 caracteres é rejeitado (23514)'
);

-- FK de organização inexistente
select throws_ok(
  $$
    insert into public.condominiums (organization_id, name)
    values ('99999999-9999-4999-8999-999999999999', 'Condomínio órfão')
  $$,
  '23503',
  null,
  'condomínio sem organização válida é rejeitado (23503)'
);

select is(
  (select count(*)::int from public.condominiums where name = 'Bloco A'),
  2,
  'dois condomínios "Bloco A" existem em organizações distintas'
);

select * from finish();
rollback;
