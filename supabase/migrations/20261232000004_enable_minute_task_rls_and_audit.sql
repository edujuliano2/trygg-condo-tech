-- Incremento 5 — E1: RLS de leitura por membership e auditoria atômica sem conteúdo.
-- ADR-018 / ADR-019 / plano técnico §4.6.

alter table public.meeting_minutes enable row level security;
alter table public.meeting_minute_versions enable row level security;
alter table public.tasks enable row level security;

create policy meeting_minutes_select_member
  on public.meeting_minutes
  for select
  to authenticated
  using (
    public.is_condominium_member(condominium_id)
    and public.is_org_member(organization_id)
  );

create policy meeting_minute_versions_select_member
  on public.meeting_minute_versions
  for select
  to authenticated
  using (
    public.is_condominium_member(condominium_id)
    and public.is_org_member(organization_id)
  );

create policy tasks_select_member
  on public.tasks
  for select
  to authenticated
  using (
    public.is_condominium_member(condominium_id)
    and public.is_org_member(organization_id)
  );

-- Auditoria de atas: apenas IDs/versões/status/contagens (sem conteúdo)
create or replace function public.audit_meeting_minute_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  if tg_op = 'INSERT' then
    v_actor := coalesce(auth.uid(), new.created_by);
    insert into public.audit_logs
      (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
    values
      (v_actor, new.organization_id, 'meeting_minute.created', 'meeting_minute', new.id,
       jsonb_build_object('version', new.current_version, 'status', new.status));
    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_actor := coalesce(auth.uid(), new.created_by);

    if new.status = 'approved' and old.status is distinct from 'approved' then
      insert into public.audit_logs
        (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
      values
        (v_actor, new.organization_id, 'meeting_minute.approved', 'meeting_minute', new.id,
         jsonb_build_object(
           'version', new.approved_version,
           'approved_by', new.approved_by
         ));
    elsif new.title is distinct from old.title
       or new.body is distinct from old.body
       or new.current_version is distinct from old.current_version
       or new.status is distinct from old.status
       or new.meeting_date is distinct from old.meeting_date
       or new.meeting_type is distinct from old.meeting_type
       or new.participants is distinct from old.participants
       or new.agenda_items is distinct from old.agenda_items
       or new.deliberations is distinct from old.deliberations
       or new.notes is distinct from old.notes then
      insert into public.audit_logs
        (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
      values
        (v_actor, new.organization_id, 'meeting_minute.edited', 'meeting_minute', new.id,
         jsonb_build_object('version', new.current_version, 'status', new.status));
    end if;

    return new;
  end if;

  v_actor := coalesce(auth.uid(), old.created_by);
  insert into public.audit_logs
    (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
  values
    (v_actor, old.organization_id, 'meeting_minute.deleted', 'meeting_minute', old.id,
     jsonb_build_object('versions_count', old.current_version, 'status', old.status));

  return old;
end;
$$;

create or replace function public.audit_meeting_minute_version_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  if tg_op = 'INSERT' and new.origin = 'ai_generation' then
    v_actor := coalesce(auth.uid(), new.author_id);
    insert into public.audit_logs
      (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
    values
      (v_actor, new.organization_id, 'meeting_minute.version_generated', 'meeting_minute',
       new.minute_id,
       jsonb_build_object(
         'version', new.version_number,
         'origin', new.origin,
         'status', new.status,
         'gaps_count', jsonb_array_length(new.gaps)
       ));
  end if;

  return new;
end;
$$;

create trigger audit_meeting_minute_change
  after insert or update or delete on public.meeting_minutes
  for each row execute function public.audit_meeting_minute_change();

create trigger audit_meeting_minute_version_change
  after insert on public.meeting_minute_versions
  for each row execute function public.audit_meeting_minute_version_change();

-- Auditoria de tarefas: sem título/descrição (apenas enums/nomes de campos)
create or replace function public.audit_task_change()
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
      (v_actor, new.organization_id, 'task.created', 'task', new.id,
       jsonb_build_object('status', new.status::text, 'priority', new.priority::text));
    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_actor := coalesce(auth.uid(), new.created_by);

    if new.status is distinct from old.status then
      insert into public.audit_logs
        (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
      values
        (v_actor, new.organization_id, 'task.status_changed', 'task', new.id,
         jsonb_build_object(
           'from_status', old.status::text,
           'to_status', new.status::text
         ));
    else
      v_changed_fields := array_remove(
        array[
          case when new.title is distinct from old.title then 'title' end,
          case when new.description is distinct from old.description then 'description' end,
          case when new.due_date is distinct from old.due_date then 'due_date' end,
          case when new.priority is distinct from old.priority then 'priority' end
        ],
        null
      );

      if array_length(v_changed_fields, 1) is not null then
        insert into public.audit_logs
          (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
        values
          (v_actor, new.organization_id, 'task.updated', 'task', new.id,
           jsonb_build_object('changed_fields', to_jsonb(v_changed_fields)));
      end if;
    end if;

    return new;
  end if;

  v_actor := coalesce(auth.uid(), old.created_by);
  insert into public.audit_logs
    (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
  values
    (v_actor, old.organization_id, 'task.deleted', 'task', old.id, '{}'::jsonb);

  return old;
end;
$$;

create trigger audit_task_change
  after insert or update or delete on public.tasks
  for each row execute function public.audit_task_change();
