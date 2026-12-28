-- pgTAP — 03: RLS, grants e isolamento multi-tenant — matriz T-01 a T-19 (ADR-004, ADR-007)
-- Execução prevista: `supabase test db` (ADR-007). Neste ambiente não há CLI/pgTAP;
-- as verificações equivalentes foram executadas via MCP `supabase-condo` (ADR-008).

begin;

select no_plan();

-- ===== Setup =====
insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@example.test', 'authenticated', 'authenticated', '{"full_name":"Owner A"}'::jsonb, now(), now()),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'member-a@example.test', 'authenticated', 'authenticated', '{"full_name":"Member A"}'::jsonb, now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'owner-b@example.test', 'authenticated', 'authenticated', '{"full_name":"Owner B"}'::jsonb, now(), now());

select set_config('test.org_a', (select id::text from public.organizations where created_by = 'aaaaaaaa-0000-4000-8000-000000000001'), true);
select set_config('test.org_b', (select id::text from public.organizations where created_by = 'bbbbbbbb-0000-4000-8000-000000000001'), true);

insert into public.organization_members (organization_id, user_id, role)
values (current_setting('test.org_a')::uuid, 'aaaaaaaa-0000-4000-8000-000000000002', 'member');

insert into public.condominiums (id, organization_id, name, created_by)
values
  ('11111111-1111-4111-8111-111111111111', current_setting('test.org_a')::uuid, 'Condo A', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('22222222-2222-4222-8222-222222222222', current_setting('test.org_b')::uuid, 'Condo B', 'bbbbbbbb-0000-4000-8000-000000000001');

-- ===== T-01 anon: sem acesso às 5 tabelas =====
set local role anon;
select set_config('test.t01', (
  select jsonb_build_object(
    'users', has_table_privilege(current_user, 'public.users', 'SELECT'),
    'organizations', has_table_privilege(current_user, 'public.organizations', 'SELECT'),
    'organization_members', has_table_privilege(current_user, 'public.organization_members', 'SELECT'),
    'condominiums', has_table_privilege(current_user, 'public.condominiums', 'SELECT'),
    'audit_logs', has_table_privilege(current_user, 'public.audit_logs', 'SELECT')
  )::text
), true);
reset role;
select is(
  current_setting('test.t01')::jsonb,
  '{"users":false,"organizations":false,"organization_members":false,"condominiums":false,"audit_logs":false}'::jsonb,
  'T-01: anon sem privilégios nas tabelas do domínio'
);

-- ===== owner A =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('test.t02', (select count(*)::text from public.condominiums), true);
select set_config('test.t04_owner', (select count(*)::text from public.condominiums where id = '22222222-2222-4222-8222-222222222222'), true);
with u as (
  update public.condominiums set name = 'Hacked B'
  where id = '22222222-2222-4222-8222-222222222222'
  returning 1
)
select set_config('test.t05_owner', (select count(*)::text from u), true);
do $$
declare v text;
begin
  begin
    insert into public.condominiums (organization_id, name)
    values (current_setting('test.org_b')::uuid, 'Intruso');
    v := 'ALLOWED';
  exception when insufficient_privilege then
    v := 'DENIED';
  end;
  perform set_config('test.t06', v, true);
end $$;
do $$
declare v text;
begin
  begin
    update public.condominiums set organization_id = current_setting('test.org_b')::uuid
    where id = '11111111-1111-4111-8111-111111111111';
    v := 'ALLOWED';
  exception when insufficient_privilege then
    v := 'DENIED';
  end;
  perform set_config('test.t07', v, true);
end $$;
with i as (
  insert into public.condominiums (organization_id, name)
  values (current_setting('test.org_a')::uuid, 'Condo A2')
  returning id
)
select set_config('test.t08', (select count(*)::text from i), true);
reset role;

select is(current_setting('test.t02')::int, 1, 'T-02: owner A vê apenas condomínios da organização A');
select is(current_setting('test.t04_owner')::int, 0, 'T-04: owner A não vê condomínio de B por id');
select is(current_setting('test.t05_owner')::int, 0, 'T-05: owner A não atualiza condomínio de B');
select is(current_setting('test.t06'), 'DENIED', 'T-06: INSERT com organization_id de B é negado');
select is(current_setting('test.t07'), 'DENIED', 'T-07: UPDATE de organization_id é negado (sem grant de coluna)');
select is(current_setting('test.t08')::int, 1, 'T-08: owner A insere condomínio em A');

-- ===== member A =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('test.t03', (select count(*)::text from public.condominiums where organization_id = current_setting('test.org_a')::uuid), true);
select set_config('test.t04_member', (select count(*)::text from public.condominiums where id = '22222222-2222-4222-8222-222222222222'), true);
with u as (
  update public.condominiums set name = 'Hacked B'
  where id = '22222222-2222-4222-8222-222222222222'
  returning 1
)
select set_config('test.t05_member', (select count(*)::text from u), true);
with i as (
  insert into public.condominiums (organization_id, name)
  values (current_setting('test.org_a')::uuid, 'Condo Member')
  returning id
)
select set_config('test.t09', (select count(*)::text from i), true);
with u as (
  update public.organizations set name = 'Hacked Org'
  where id = current_setting('test.org_a')::uuid
  returning 1
)
select set_config('test.t10', (select count(*)::text from u), true);
select set_config('test.t13', (
  select count(*)::text from public.organization_members
  where user_id <> 'aaaaaaaa-0000-4000-8000-000000000002'
), true);
do $$
declare v text;
begin
  begin
    insert into public.organization_members (organization_id, user_id, role)
    values (current_setting('test.org_a')::uuid, 'bbbbbbbb-0000-4000-8000-000000000001', 'member');
    v := 'ALLOWED';
  exception when insufficient_privilege then
    v := 'DENIED';
  end;
  perform set_config('test.t12', v, true);
end $$;
select set_config('test.t19', public.is_org_owner(current_setting('test.org_a')::uuid)::text, true);
reset role;

select is(current_setting('test.t03')::int, 2, 'T-03: member A vê os condomínios da organização A');
select is(current_setting('test.t04_member')::int, 0, 'T-04: member A não vê condomínio de B por id');
select is(current_setting('test.t05_member')::int, 0, 'T-05: member A não atualiza condomínio de B');
select is(current_setting('test.t09')::int, 1, 'T-09: member A insere condomínio em A (D-03)');
select is(current_setting('test.t10')::int, 0, 'T-10: member A não atualiza organizations.name');
select is(current_setting('test.t13')::int, 0, 'T-13: member A vê apenas os próprios vínculos');
select is(current_setting('test.t12'), 'DENIED', 'T-12: member não escreve organization_members');
select is(current_setting('test.t19'), 'false', 'T-19: member não é owner (is_org_owner=false)');

-- ===== owner A: UPDATE organization permitido (T-11) =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
with u as (
  update public.organizations set name = 'Org A Atualizada'
  where id = current_setting('test.org_a')::uuid
  returning 1
)
select set_config('test.t11', (select count(*)::text from u), true);
select set_config('test.t14_select', (select count(*)::text from public.users where id = 'bbbbbbbb-0000-4000-8000-000000000001'), true);
do $$
declare v text;
begin
  begin
    update public.users set email = 'hacked@example.test'
    where id = 'aaaaaaaa-0000-4000-8000-000000000001';
    v := 'ALLOWED';
  exception when insufficient_privilege then
    v := 'DENIED';
  end;
  perform set_config('test.t15', v, true);
end $$;
do $$
declare v text;
begin
  begin
    perform count(*) from public.audit_logs;
    v := 'ALLOWED';
  exception when insufficient_privilege then
    v := 'DENIED';
  end;
  perform set_config('test.t16', v, true);
end $$;
do $$
declare v text;
begin
  begin
    delete from public.condominiums where id = '11111111-1111-4111-8111-111111111111';
    v := 'ALLOWED';
  exception when insufficient_privilege then
    v := 'DENIED';
  end;
  perform set_config('test.t17', v, true);
end $$;
reset role;

select is(current_setting('test.t11')::int, 1, 'T-11: owner atualiza organizations.name da própria organização');
select is(current_setting('test.t14_select')::int, 0, 'T-14: usuário A não lê public.users de B');
select is(current_setting('test.t15'), 'DENIED', 'T-15: UPDATE de public.users.email é negado');
select is(current_setting('test.t16'), 'DENIED', 'T-16: authenticated não acessa audit_logs');
select is(current_setting('test.t17'), 'DENIED', 'T-17: DELETE de condomínios é negado');

-- T-18 (página de não encontrado + audit security.access_denied) é verificado no E2E/E5;
-- no banco, T-04/T-05 cobrem o isolamento por id.

select * from finish();
rollback;
