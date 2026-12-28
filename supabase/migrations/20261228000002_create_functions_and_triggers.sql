-- Migration 20261228000002 — Funções auxiliares, provisionamento, auditoria e triggers
-- Incremento 1 — Fundação (ADR-002, ADR-003, ADR-004, ADR-006).
-- Todas as funções SECURITY DEFINER usam search_path = '' e referências qualificadas.

-- ---------------------------------------------------------------------------
-- Helpers de RLS (ADR-004)
-- ---------------------------------------------------------------------------
create or replace function public.is_org_member(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = target_org_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_org_owner(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = target_org_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
  );
$$;

-- ---------------------------------------------------------------------------
-- Provisionamento atômico no cadastro (ADR-003): users + organization + owner + audit
-- ---------------------------------------------------------------------------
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
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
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
    (new.id, v_org_id, 'auth.signup', 'user', new.id, jsonb_build_object('role', 'owner'));

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sincronização de e-mail confirmado em auth.users -> public.users + auditoria (ADR-006)
-- ---------------------------------------------------------------------------
create or replace function public.handle_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not distinct from old.email then
    return new;
  end if;

  update public.users
  set email = new.email
  where id = new.id;

  if not found then
    return new;
  end if;

  insert into public.audit_logs
    (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
  select
    new.id,
    m.organization_id,
    'profile.email_changed',
    'user',
    new.id,
    '{}'::jsonb
  from public.organization_members m
  where m.user_id = new.id;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Auditoria atômica de condomínios (ADR-006)
-- ---------------------------------------------------------------------------
create or replace function public.audit_condominium_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_changed_fields text[];
begin
  if tg_op = 'INSERT' then
    v_actor := coalesce(auth.uid(), new.created_by);

    insert into public.audit_logs
      (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
    values
      (
        v_actor,
        new.organization_id,
        'condominium.created',
        'condominium',
        new.id,
        jsonb_build_object('name', new.name)
      );

    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_actor := coalesce(auth.uid(), new.created_by, old.created_by);
    v_changed_fields := array_remove(
      array[
        case when new.name is distinct from old.name then 'name' end,
        case when new.address is distinct from old.address then 'address' end
      ],
      null
    );

    insert into public.audit_logs
      (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
    values
      (
        v_actor,
        new.organization_id,
        'condominium.updated',
        'condominium',
        new.id,
        jsonb_build_object('changed_fields', to_jsonb(v_changed_fields))
      );

    return new;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Provisionamento ao criar usuário no Supabase Auth
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Sincronização de e-mail quando alterado/confirmado no Supabase Auth
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (new.email is distinct from old.email)
  execute function public.handle_user_email_updated();

-- updated_at automático
create trigger set_users_updated_at
  before update on public.users
  for each row
  execute function public.set_updated_at();

create trigger set_organizations_updated_at
  before update on public.organizations
  for each row
  execute function public.set_updated_at();

create trigger set_organization_members_updated_at
  before update on public.organization_members
  for each row
  execute function public.set_updated_at();

create trigger set_condominiums_updated_at
  before update on public.condominiums
  for each row
  execute function public.set_updated_at();

-- Auditoria de criação/edição de condomínios
create trigger audit_condominium_change
  after insert or update on public.condominiums
  for each row
  execute function public.audit_condominium_change();
