-- Incremento 4 — E1: RLS de leitura por membership e auditoria atômica sem conteúdo.
-- ADR-016 / plano técnico §4.5.

alter table public.announcements enable row level security;
alter table public.announcement_versions enable row level security;

create policy announcements_select_member
  on public.announcements
  for select
  to authenticated
  using (
    public.is_condominium_member(condominium_id)
    and public.is_org_member(organization_id)
  );

create policy announcement_versions_select_member
  on public.announcement_versions
  for select
  to authenticated
  using (
    public.is_condominium_member(condominium_id)
    and public.is_org_member(organization_id)
  );

-- Auditoria de announcements: sem conteúdo (título/assunto/corpo/solicitação)
create or replace function public.audit_announcement_change()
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
      (v_actor, new.organization_id, 'announcement.created', 'announcement', new.id,
       jsonb_build_object('version', new.current_version, 'status', new.status));
    return new;
  end if;

  if tg_op = 'UPDATE' then
    v_actor := coalesce(auth.uid(), new.created_by);

    if new.status = 'approved' and old.status is distinct from 'approved' then
      insert into public.audit_logs
        (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
      values
        (v_actor, new.organization_id, 'announcement.approved', 'announcement', new.id,
         jsonb_build_object(
           'version', new.approved_version,
           'approved_by', new.approved_by
         ));
    elsif new.title is distinct from old.title
       or new.subject is distinct from old.subject
       or new.body is distinct from old.body
       or new.current_version is distinct from old.current_version
       or new.status is distinct from old.status then
      insert into public.audit_logs
        (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
      values
        (v_actor, new.organization_id, 'announcement.edited', 'announcement', new.id,
         jsonb_build_object('version', new.current_version, 'status', new.status));
    end if;

    return new;
  end if;

  v_actor := coalesce(auth.uid(), old.created_by);
  insert into public.audit_logs
    (actor_user_id, organization_id, action, resource_type, resource_id, metadata)
  values
    (v_actor, old.organization_id, 'announcement.deleted', 'announcement', old.id,
     jsonb_build_object('versions_count', old.current_version, 'status', old.status));

  return old;
end;
$$;

-- Auditoria de versão gerada por IA: apenas metadados/contagens, sem conteúdo
create or replace function public.audit_announcement_version_change()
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
      (v_actor, new.organization_id, 'announcement.version_generated', 'announcement',
       new.announcement_id,
       jsonb_build_object(
         'version', new.version_number,
         'origin', new.origin,
         'status', new.status,
         'sources_count', jsonb_array_length(new.sources),
         'gaps_count', jsonb_array_length(new.gaps)
       ));
  end if;

  return new;
end;
$$;

create trigger audit_announcement_change
  after insert or update or delete on public.announcements
  for each row execute function public.audit_announcement_change();

create trigger audit_announcement_version_change
  after insert on public.announcement_versions
  for each row execute function public.audit_announcement_version_change();
