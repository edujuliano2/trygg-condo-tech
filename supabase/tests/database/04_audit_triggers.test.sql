-- pgTAP — 04: Triggers de auditoria e sincronização de e-mail (ADR-006)
-- Execução prevista: `supabase test db` (ADR-007). Neste ambiente não há CLI/pgTAP;
-- as verificações equivalentes foram executadas via MCP `supabase-condo` (ADR-008).

begin;

select no_plan();

insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@example.test', 'authenticated', 'authenticated', '{"full_name":"Owner A"}'::jsonb, now(), now()),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'member-a@example.test', 'authenticated', 'authenticated', '{"full_name":"Member A"}'::jsonb, now(), now());

select set_config('test.org_a', (select id::text from public.organizations where created_by = 'aaaaaaaa-0000-4000-8000-000000000001'), true);

insert into public.organization_members (organization_id, user_id, role)
values (current_setting('test.org_a')::uuid, 'aaaaaaaa-0000-4000-8000-000000000002', 'member');

-- Criação autenticada: created_by default auth.uid() + auditoria condominium.created
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.condominiums (organization_id, name, address)
values (current_setting('test.org_a')::uuid, 'Condo Aud', 'Rua A');
reset role;

select is(
  (
    select created_by
    from public.condominiums
    where organization_id = current_setting('test.org_a')::uuid
      and name = 'Condo Aud'
  ),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
  'created_by usa auth.uid() por default'
);

select is(
  (
    select metadata
    from public.audit_logs
    where action = 'condominium.created'
      and organization_id = current_setting('test.org_a')::uuid
  ),
  '{"name":"Condo Aud"}'::jsonb,
  'trigger registra condominium.created com metadata mínima {name}'
);

-- Edição por member: condominium.updated com changed_fields
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}', true);
update public.condominiums
set name = 'Condo Aud Editado'
where organization_id = current_setting('test.org_a')::uuid
  and name = 'Condo Aud';
reset role;

select is(
  (
    select metadata
    from public.audit_logs
    where action = 'condominium.updated'
      and organization_id = current_setting('test.org_a')::uuid
    order by id desc
    limit 1
  ),
  '{"changed_fields":["name"]}'::jsonb,
  'trigger registra condominium.updated com changed_fields'
);

select is(
  (
    select actor_user_id
    from public.audit_logs
    where action = 'condominium.updated'
      and organization_id = current_setting('test.org_a')::uuid
    order by id desc
    limit 1
  ),
  'aaaaaaaa-0000-4000-8000-000000000002'::uuid,
  'ator da auditoria de edição é auth.uid()'
);

-- updated_at mantido pelo trigger
update public.condominiums
set created_at = now() - interval '1 day', updated_at = now() - interval '1 day'
where organization_id = current_setting('test.org_a')::uuid;

update public.condominiums
set name = 'Condo Aud Updated At'
where organization_id = current_setting('test.org_a')::uuid;

select ok(
  (
    select updated_at > created_at
    from public.condominiums
    where organization_id = current_setting('test.org_a')::uuid
    limit 1
  ),
  'trigger set_updated_at atualiza updated_at'
);

-- Sincronização de e-mail confirmado
update auth.users
set email = 'owner-a-new@example.test'
where id = 'aaaaaaaa-0000-4000-8000-000000000001';

select is(
  (select email from public.users where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'owner-a-new@example.test',
  'trigger sincroniza public.users.email após alteração em auth.users'
);

select is(
  (
    select metadata
    from public.audit_logs
    where action = 'profile.email_changed'
      and actor_user_id = 'aaaaaaaa-0000-4000-8000-000000000001'
    order by id desc
    limit 1
  ),
  '{}'::jsonb,
  'auditoria profile.email_changed não armazena e-mail em metadata'
);

select is(
  (
    select count(*)::int
    from public.audit_logs
    where action = 'profile.email_changed'
      and metadata::text like '%@%'
  ),
  0,
  'nenhum metadata de auditoria contém e-mail'
);

select * from finish();
rollback;
