-- pgTAP — 01: Provisionamento atômico no cadastro (ADR-003, D-01, ER-10)
-- Execução prevista: `supabase test db` (ADR-007). Neste ambiente não há CLI/pgTAP;
-- as verificações equivalentes foram executadas via MCP `supabase-condo` (ADR-008).

begin;

select no_plan();

-- Provisionamento com full_name informado
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values (
  'aaaaaaaa-0000-4000-8000-000000000001',
  'sindico@example.test',
  'authenticated',
  'authenticated',
  '{"full_name":"  Síndico Teste  "}'::jsonb,
  now(),
  now()
);

select is(
  (select count(*)::int from public.users where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  1,
  'trigger cria public.users'
);

select is(
  (select full_name from public.users where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'Síndico Teste',
  'full_name é normalizado (trim) a partir de raw_user_meta_data'
);

select is(
  (
    select count(*)::int
    from public.organizations o
    where o.created_by = 'aaaaaaaa-0000-4000-8000-000000000001'
      and o.name = 'Síndico Teste'
  ),
  1,
  'trigger cria organização inicial com nome derivado do síndico'
);

select is(
  (
    select count(*)::int
    from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.user_id = 'aaaaaaaa-0000-4000-8000-000000000001'
      and m.role = 'owner'
      and o.created_by = 'aaaaaaaa-0000-4000-8000-000000000001'
  ),
  1,
  'trigger vincula usuário como owner da organização inicial'
);

select is(
  (
    select metadata
    from public.audit_logs
    where actor_user_id = 'aaaaaaaa-0000-4000-8000-000000000001'
      and action = 'auth.signup'
  ),
  '{"role":"owner"}'::jsonb,
  'trigger registra audit_logs auth.signup com metadata mínima'
);

-- Fallback de nome pelo prefixo do e-mail
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values (
  'cccccccc-0000-4000-8000-000000000001',
  'fallback@example.test',
  'authenticated',
  'authenticated',
  null,
  now(),
  now()
);

select is(
  (select full_name from public.users where id = 'cccccccc-0000-4000-8000-000000000001'),
  'fallback',
  'fallback do nome usa o prefixo do e-mail'
);

select is(
  (
    select o.name
    from public.organizations o
    where o.created_by = 'cccccccc-0000-4000-8000-000000000001'
  ),
  'fallback',
  'organização inicial usa o fallback do nome'
);

-- ER-10: falha no provisionamento reverte tudo (atomicidade)
create or replace function public._pgtap_fail_membership()
returns trigger
language plpgsql
as $$
begin
  raise exception 'forced membership failure';
end;
$$;

create trigger _pgtap_fail_membership
  before insert on public.organization_members
  for each row
  execute function public._pgtap_fail_membership();

select throws_ok(
  $$
    insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
    values (
      'dddddddd-0000-4000-8000-000000000001',
      'fail@example.test',
      'authenticated',
      'authenticated',
      '{"full_name":"Fail User"}'::jsonb,
      now(),
      now()
    )
  $$,
  'P0001',
  'forced membership failure',
  'falha no membership impede o cadastro (ER-10)'
);

select is(
  (select count(*)::int from auth.users where id = 'dddddddd-0000-4000-8000-000000000001'),
  0,
  'falha no provisionamento não deixa usuário em auth.users'
);

select is(
  (select count(*)::int from public.users where id = 'dddddddd-0000-4000-8000-000000000001'),
  0,
  'falha no provisionamento não deixa perfil em public.users'
);

select is(
  (select count(*)::int from public.organizations where created_by = 'dddddddd-0000-4000-8000-000000000001'),
  0,
  'falha no provisionamento não deixa organização órfã'
);

select is(
  (select count(*)::int from public.organization_members where user_id = 'dddddddd-0000-4000-8000-000000000001'),
  0,
  'falha no provisionamento não deixa vínculo órfão'
);

select is(
  (select count(*)::int from public.audit_logs where actor_user_id = 'dddddddd-0000-4000-8000-000000000001'),
  0,
  'falha no provisionamento não deixa auditoria parcial'
);

drop trigger _pgtap_fail_membership on public.organization_members;
drop function public._pgtap_fail_membership();

-- Nova tentativa após remover a condição de falha
select lives_ok(
  $$
    insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
    values (
      'dddddddd-0000-4000-8000-000000000001',
      'fail@example.test',
      'authenticated',
      'authenticated',
      '{"full_name":"Fail User"}'::jsonb,
      now(),
      now()
    )
  $$,
  'nova tentativa de cadastro é permitida após a falha'
);

select is(
  (
    select count(*)::int
    from public.organization_members
    where user_id = 'dddddddd-0000-4000-8000-000000000001'
      and role = 'owner'
  ),
  1,
  'nova tentativa conclui o provisionamento com vínculo owner'
);

select * from finish();
rollback;
