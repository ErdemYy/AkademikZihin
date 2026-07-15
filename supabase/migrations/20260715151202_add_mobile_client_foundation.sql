alter table public.notifications add column read_at timestamptz;

create index notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

create or replace function public.mark_own_notification_read(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  update public.notifications
  set read_at = coalesce(read_at, now())
  where id = p_notification_id and user_id = v_user_id;
  return found;
end;
$$;

revoke all on function public.mark_own_notification_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_own_notification_read(uuid) to authenticated, service_role;
