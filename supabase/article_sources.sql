-- Keep each ordered bibliography under the article's own RLS and version check.
begin;
set local lock_timeout = '4s';
create or replace function private.valid_article_sources(items jsonb)
returns boolean language plpgsql immutable strict security invoker set search_path='' as $$
declare
  item jsonb;
  link text;
begin
  if jsonb_typeof(items) <> 'array' then return false; end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) <> 'object' then return false; end if;
    if jsonb_typeof(item->'title') is distinct from 'string'
       or jsonb_typeof(item->'url') is distinct from 'string'
       or item - 'title' - 'url' <> '{}'::jsonb then return false; end if;
    link := item->>'url';
    if link = '' and (item->>'title') !~ '[^[:space:]]' then return false; end if;
    if link <> '' and (link !~* '^https?://[^/?#@[:space:]]+([/?#]|$)'
       or link ~ '[[:space:][:cntrl:]]' or strpos(link, chr(92)) > 0) then
      return false;
    end if;
  end loop;
  return true;
end $$;
revoke all on function private.valid_article_sources(jsonb) from public,anon;
grant execute on function private.valid_article_sources(jsonb) to authenticated,service_role;

alter table public.articles add column if not exists sources jsonb not null default '[]'::jsonb;
do $$begin
  if not exists (select 1 from pg_constraint where conrelid='public.articles'::regclass and conname='articles_sources_valid') then
    alter table public.articles add constraint articles_sources_valid
      check (private.valid_article_sources(sources));
  end if;
end$$;
notify pgrst, 'reload schema';
commit;
