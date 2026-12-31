-- Requires the editorial schema with private.team_role() and article_guard.
begin;
set local lock_timeout = '4s';
alter table public.articles add column if not exists scheduled_at timestamptz;
alter table public.articles drop constraint if exists articles_status_check;
alter table public.articles add constraint articles_status_check check (
  (status in ('draft','published') and scheduled_at is null)
  or (status='scheduled' and scheduled_at is not null and isfinite(scheduled_at) and published_at is null)
);

-- RLS already restricts writers to their own drafts. Scheduled rows are a distinct
-- state so that a writer cannot change approved content ahead of publication.
create or replace function private.check_publication_time() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.status <> 'scheduled' then
    new.scheduled_at := null;
  elsif tg_op='INSERT' or old.status is distinct from new.status
        or old.scheduled_at is distinct from new.scheduled_at then
    if new.scheduled_at is null or not isfinite(new.scheduled_at)
       or new.scheduled_at <= clock_timestamp() then
      raise exception 'Elegí una fecha y hora futuras para la publicación.' using errcode='22023';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.check_publication_time() from public,anon,authenticated;
create or replace trigger check_publication_time before insert or update on public.articles
  for each row execute function private.check_publication_time();

create index if not exists articles_scheduled_at_idx on public.articles(scheduled_at)
  where status='scheduled';

-- Only the database job owner can run this function. The existing trigger
-- sets updated_at and the event log records the transition to published.
create or replace function private.publish_scheduled_articles() returns integer
language plpgsql security invoker set search_path='' as $$
declare
  cutoff timestamptz := clock_timestamp();
  processed integer;
begin
  with due as (
    select id from public.articles
    where status='scheduled' and scheduled_at <= cutoff
    order by scheduled_at, id for update skip locked
  )
  update public.articles a
    set status='published', published_at=a.scheduled_at, scheduled_at=null
    from due where a.id=due.id and a.status='scheduled' and a.scheduled_at <= cutoff;
  get diagnostics processed = row_count;
  return processed;
end $$;
revoke all on function private.publish_scheduled_articles() from public,anon,authenticated,service_role;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('lmc-publicar-notas','* * * * *','select private.publish_scheduled_articles();');
notify pgrst,'reload schema';
commit;
