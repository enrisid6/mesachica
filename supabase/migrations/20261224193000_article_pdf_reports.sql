alter table public.articles
  add column report_path text,
  add column report_visible boolean not null default false,
  add constraint report_requires_file check (not report_visible or report_path is not null);
create unique index articles_report_file on public.articles(report_path) where report_path is not null;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('informes','informes',false,10485760,array['application/pdf']);

create policy informes_upload on storage.objects for insert to authenticated with check (
 bucket_id='informes' and private.team_role() in ('admin','editor','writer')
 and name ~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}[.]pdf$')
);
create policy informes_read on storage.objects for select to anon,authenticated using (
 bucket_id='informes' and exists (
  select 1 from public.articles a where a.report_path=storage.objects.name
  and ((a.status='published' and a.report_visible)
       or private.team_role() in ('editor','admin')
       or (private.team_role()='writer' and a.created_by=auth.uid()))
 )
);

-- Only a fresh upload by the current user can replace an attachment.
create function private.guard_report() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.report_path is not distinct from old.report_path then return new; end if;
 if new.report_path is not null and not exists (
  select 1 from storage.objects where bucket_id='informes' and name=new.report_path
  and split_part(name,'/',1)=auth.uid()::text
 ) then raise exception 'El informe no corresponde a una carga propia.'; end if;
 return new;
end $$;
revoke all on function private.guard_report() from public;
create trigger guard_report before insert or update of report_path on public.articles
for each row execute function private.guard_report();
