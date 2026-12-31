-- Run after the editorial, comment and report migrations.
begin;
set local lock_timeout = '4s';
revoke all on public.articles, public.editors, public.categories, public.authors, public.comment_reads from public, anon, authenticated;
grant select on public.articles, public.categories, public.authors to anon, authenticated;
grant select on public.editors, public.comment_reads to authenticated;
grant insert, update on public.articles, public.comment_reads to authenticated;
grant insert(user_id,display_name,role), update(role) on public.editors to authenticated;
grant insert, update, delete on public.categories, public.authors to authenticated;
revoke execute on function public.article_guard(), public.membership_guard(), public.sync_author_name() from public,anon,authenticated;

-- Maintain a private trail without article bodies, addresses, passwords or tokens.
create table if not exists private.editorial_events (
  happened_at timestamptz not null default now(), actor uuid, action text not null,
  resource text not null, resource_id text, previous_state text, next_state text
);
alter table private.editorial_events enable row level security;
revoke all on private.editorial_events from public,anon,authenticated;
create or replace function private.log_editorial_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 prev jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
 curr jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
 item jsonb := coalesce(curr,prev);
begin
 insert into private.editorial_events(actor,action,resource,resource_id,previous_state,next_state)
 values(auth.uid(),tg_op,tg_table_name,coalesce(item->>'id',item->>'user_id'),
 coalesce(prev->>'role',prev->>'status'),coalesce(curr->>'role',curr->>'status'));
 return null;
end $$;
revoke all on function private.log_editorial_event() from public,anon,authenticated;
do $$declare t text; begin
 foreach t in array array['articles','editors','categories','authors','comments'] loop
  execute format('create or replace trigger log_editorial_event after %s on public.%I for each row execute function private.log_editorial_event()',case when t='comments' then 'update or delete' else 'insert or update or delete' end,t);
 end loop;
end $$;

-- The old public bucket remains for public author portraits. New covers use private storage.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('portadas','portadas',false,5242880,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict(id) do nothing;
do $$begin
 if not exists(select 1 from storage.buckets where id='portadas' and public=false) then
  raise exception 'Se requiere almacenamiento privado para portadas';
 end if;
end $$;
create or replace function private.image_in_use(object_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.articles where right(image_url,length(object_name)+1)='/'||object_name)
 or exists(select 1 from public.authors where right(photo_url,length(object_name)+1)='/'||object_name)
$$;
revoke all on function private.image_in_use(text) from public, anon;
grant execute on function private.image_in_use(text) to authenticated;
drop policy if exists covers_select on storage.objects;
create policy covers_select on storage.objects for select to anon,authenticated using (
 bucket_id='portadas' and (
  (select private.team_role()) in ('admin','editor')
  or ((select private.team_role())='writer' and (storage.foldername(name))[1]=(select auth.uid())::text)
  or exists(select 1 from public.articles a where a.status='published' and
   a.image_url='https://qjwqificdwnoxaudxjda.supabase.co/storage/v1/object/authenticated/portadas/'||objects.name)
 ));
drop policy if exists covers_insert on storage.objects;
create policy covers_insert on storage.objects for insert to authenticated with check (
 bucket_id='portadas' and (select private.team_role()) in ('admin','editor','writer')
 and name ~ ('^'||(select auth.uid())::text||'/[0-9a-f-]{36}[.](jpeg|png|webp|avif)$')
);
drop policy if exists covers_delete_unused on storage.objects;
create policy covers_delete_unused on storage.objects for delete to authenticated using (
 bucket_id='portadas' and ((select private.team_role()) in ('admin','editor')
 or ((select private.team_role())='writer' and (storage.foldername(name))[1]=(select auth.uid())::text))
 and not private.image_in_use(name)
);
commit;

-- Enable once the client supports TOTP enrollment.
begin;
set local lock_timeout = '4s';
create or replace function private.team_role()
returns text language sql stable security definer set search_path='' as $$
 select e.role from public.editors e
 join auth.users u on u.id=e.user_id
 join auth.sessions s on s.user_id=e.user_id
 where e.user_id=(select auth.uid())
 and (select auth.jwt()->>'aal')='aal2'
 and s.id=nullif((select auth.jwt()->>'session_id'),'')::uuid
 and (s.not_after is null or s.not_after>now())
 and u.deleted_at is null and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<=now())
 and exists (select 1 from auth.mfa_factors f where f.user_id=e.user_id and f.status='verified' and f.factor_type='totp')
$$;
revoke all on function private.team_role() from public;
grant execute on function private.team_role() to anon, authenticated;
-- Self lookup is deliberately available for MFA enrollment. Only verified admins can list others.
create or replace function public.editorial_access() returns boolean
language sql stable security invoker set search_path='' as $$
 select private.team_role() in ('admin','editor','writer') is true
$$;
revoke all on function public.editorial_access() from public,anon;
grant execute on function public.editorial_access() to authenticated;

alter policy editorial_upload on storage.objects with check (
 bucket_id='editorial' and (select private.team_role()) in ('admin','editor')
 and name ~ ('^'||(select auth.uid())::text||'/[0-9a-f-]{36}[.](jpeg|png|webp|avif)$')
);

create or replace function private.protect_editorial_names() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.editors where user_id=auth.uid()) then
  if private.team_role() is null then
   raise exception 'Verificá tu segundo factor en Redacción antes de comentar.';
  end if;
 elsif exists(select 1 from public.editors where
  lower(regexp_replace(trim(display_name),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(new.full_name),'[[:space:]]+',' ','g'))) then
   raise exception 'Ese nombre está reservado para la redacción.';
 end if;
 return new;
end $$;
revoke all on function private.protect_editorial_names() from public,anon,authenticated;
create or replace trigger protect_editorial_names before insert on public.comments
for each row execute function private.protect_editorial_names();
notify pgrst, 'reload schema';
commit;
