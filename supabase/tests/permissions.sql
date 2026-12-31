-- Integration test against the real schema. All fixtures are rolled back.
begin;
insert into auth.users(id) values ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002'),('10000000-0000-0000-0000-000000000003'),('10000000-0000-0000-0000-000000000004');
-- Transaction-only fixture IDs, without credentials, addresses or refresh tokens.
update auth.users set email_confirmed_at=now() where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003');
insert into auth.sessions(id,user_id,aal)
 select gen_random_uuid(),id,'aal2' from auth.users where id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003');
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
 select gen_random_uuid(),user_id,'totp','verified',now(),now() from auth.sessions where user_id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003');
do $$declare s record; begin
 for s in select user_id,id from auth.sessions where user_id in ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003') loop
  perform set_config('fixture.sid'||right(s.user_id::text,1),s.id::text,true);
 end loop;
end$$;
insert into public.editors(user_id,role) values ('10000000-0000-0000-0000-000000000001','admin'),('10000000-0000-0000-0000-000000000002','editor'),('10000000-0000-0000-0000-000000000003','writer');
set local role authenticated;
do $$begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
 perform set_config('request.jwt.claims',json_build_object('aal','aal1','session_id',current_setting('fixture.sid1'))::text,true);
 if public.editorial_access() or private.team_role() is not null then raise exception 'FAIL single factor'; end if;
 if (select count(*) from public.editors)<>1 then raise exception 'FAIL enrollment self only'; end if;
 perform set_config('request.jwt.claims',json_build_object('aal','aal2','session_id',gen_random_uuid())::text,true);
 if public.editorial_access() then raise exception 'FAIL absent session'; end if;
end$$;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000003','aal','aal2','session_id',current_setting('fixture.sid3'))::text,true);
end $$;
insert into public.articles(id,title,section,body) values('20000000-0000-0000-0000-000000000001','TEST writer','Ideas','Persistencia de prueba');
-- References inherit the article permissions. Exercise validation, edits and ordering.
do $$begin
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001' and sources='[]'::jsonb) then raise exception 'FAIL default sources'; end if;
 begin
   update public.articles set sources='[{"title":"Enlace inválido","url":"data:text/plain,test"}]' where id='20000000-0000-0000-0000-000000000001';
   raise exception 'FAIL invalid source URL';
 exception when check_violation then null; end;
 begin
   update public.articles set sources='[{"title":"","url":""}]' where id='20000000-0000-0000-0000-000000000001';
   raise exception 'FAIL empty source';
 exception when check_violation then null; end;
end$$;
update public.articles set sources='[{"title":"Prueba","url":""}]' where id='20000000-0000-0000-0000-000000000001';
update public.articles set sources='[]' where id='20000000-0000-0000-0000-000000000001';
update public.articles set sources='[{"title":"Libro, p. 12","url":""},{"title":"Informe","url":"https://example.org/informe?ed=1#p2"}]' where id='20000000-0000-0000-0000-000000000001';
do $$begin
 begin insert into public.articles(title,section,body,status) values('UNAUTHORIZED','Ideas','x','published');raise exception 'FAIL writer published';exception when insufficient_privilege then null;end;
 begin update public.editors set role='admin' where user_id=auth.uid();if found then raise exception 'FAIL role escalation';end if;exception when insufficient_privilege then null;end;
 begin insert into public.categories(name) values('UNAUTHORIZED');raise exception 'FAIL writer managed categories';exception when insufficient_privilege then null;end;
end$$;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000004',true);
 perform set_config('request.jwt.claims','{}',true);
end $$;
do $$begin
 if exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001') then raise exception 'FAIL outsider read draft';end if;
 begin insert into public.articles(title,section,body) values('UNAUTHORIZED','Ideas','x');raise exception 'FAIL outsider inserted';exception when insufficient_privilege then null;end;
end$$;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000002','aal','aal2','session_id',current_setting('fixture.sid2'))::text,true);
end $$;
-- The writer owns this fixture. Only an editor or admin can schedule it.
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000003','aal','aal2','session_id',current_setting('fixture.sid3'))::text,true);
end $$;
do $$begin
 begin
  update public.articles set status='scheduled',scheduled_at=now()+interval '1 day' where id='20000000-0000-0000-0000-000000000001';
  if found then raise exception 'FAIL writer scheduled'; end if;
 exception when insufficient_privilege then null; end;
 if has_function_privilege(current_user,'private.publish_scheduled_articles()','execute') then
   raise exception 'FAIL web role can run cron function';
 end if;
end$$;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000002','aal','aal2','session_id',current_setting('fixture.sid2'))::text,true);
end $$;
do $$begin
 begin
  update public.articles set status='scheduled',scheduled_at=now()-interval '1 minute' where id='20000000-0000-0000-0000-000000000001';
  raise exception 'FAIL past date';
 exception when invalid_parameter_value then null; end;
end$$;
update public.articles set status='scheduled',scheduled_at=now()+interval '1 day' where id='20000000-0000-0000-0000-000000000001';
do $$begin
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001' and status='scheduled' and published_at is null) then raise exception 'FAIL scheduling'; end if;
end$$;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000003','aal','aal2','session_id',current_setting('fixture.sid3'))::text,true);
end $$;
do $$begin
 update public.articles set title='Unexpected change' where id='20000000-0000-0000-0000-000000000001';
 if found then raise exception 'FAIL edited scheduled note'; end if;
end$$;
set local role anon;
do $$ begin
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{}',true);
end $$;
do $$begin
 if exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001') then raise exception 'FAIL early visibility'; end if;
end$$;
reset role;
do $$begin
 perform private.publish_scheduled_articles();
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001' and status='scheduled') then raise exception 'FAIL published early'; end if;
end$$;
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000002','aal','aal2','session_id',current_setting('fixture.sid2'))::text,true);
end $$;
update public.articles set status='draft' where id='20000000-0000-0000-0000-000000000001';
do $$begin
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001' and status='draft' and scheduled_at is null) then raise exception 'FAIL cancel'; end if;
end$$;
update public.articles set status='scheduled', scheduled_at=now()+interval '1 day' where id='20000000-0000-0000-0000-000000000001';
update public.articles set scheduled_at=clock_timestamp()+interval '250 milliseconds' where id='20000000-0000-0000-0000-000000000001';
reset role;
do $$ begin
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{}',true);
end $$;
do $$declare expected timestamptz; begin
 select scheduled_at into expected from public.articles where id='20000000-0000-0000-0000-000000000001';
 perform pg_sleep(0.3);
 perform private.publish_scheduled_articles();
 perform private.publish_scheduled_articles();
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001' and status='published' and scheduled_at is null and published_at=expected) then raise exception 'FAIL timed publication'; end if;
 if (select count(*) from private.editorial_events where resource_id='20000000-0000-0000-0000-000000000001'::text and previous_state='scheduled' and next_state='published')<>1 then raise exception 'FAIL published twice'; end if;
end$$;
set local role anon;
do $$begin
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001' and status='published') then raise exception 'FAIL missing publication'; end if;
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001' and sources->0->>'title'='Libro, p. 12' and sources->1->>'url'='https://example.org/informe?ed=1#p2') then raise exception 'FAIL published sources'; end if;
end$$;
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000002','aal','aal2','session_id',current_setting('fixture.sid2'))::text,true);
end $$;
update public.articles set status='draft' where id='20000000-0000-0000-0000-000000000001';
update public.articles set title='TEST edited',status='published' where id='20000000-0000-0000-0000-000000000001';
do $$begin
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001' and status='published' and published_at is not null) then raise exception 'FAIL editor publishing';end if;
 begin update public.articles set created_by=auth.uid() where id='20000000-0000-0000-0000-000000000001';raise exception 'FAIL owner reassignment';exception when raise_exception then if sqlerrm='FAIL owner reassignment' then raise;end if;end;
end$$;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000003','aal','aal2','session_id',current_setting('fixture.sid3'))::text,true);
end $$;
do $$begin
 update public.articles set body='UNAUTHORIZED' where id='20000000-0000-0000-0000-000000000001';if found then raise exception 'FAIL writer edited published';end if;
end$$;
set local role anon;
do $$ begin
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{}',true);
end $$;
do $$begin
 if not exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001') then raise exception 'FAIL public read';end if;
end$$;
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000002','aal','aal2','session_id',current_setting('fixture.sid2'))::text,true);
end $$;
update public.articles set status='draft' where id='20000000-0000-0000-0000-000000000001';
set local role anon;
do $$ begin
 perform set_config('request.jwt.claim.sub','',true);
 perform set_config('request.jwt.claims','{}',true);
end $$;
do $$begin
 if exists(select 1 from public.articles where id='20000000-0000-0000-0000-000000000001') then raise exception 'FAIL unpublished visible';end if;
end$$;
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
 perform set_config('request.jwt.claims',json_build_object('sub','10000000-0000-0000-0000-000000000001','aal','aal2','session_id',current_setting('fixture.sid1'))::text,true);
end $$;
update public.editors set role='editor' where user_id='10000000-0000-0000-0000-000000000003';
do $$begin
 if not exists(select 1 from public.editors where user_id='10000000-0000-0000-0000-000000000003' and role='editor') then raise exception 'FAIL admin role management';end if;
end$$;
select 'PASS: source validation, editing and publication, schedule, cancel, change time, past date denial, writer restrictions, private until due, automatic publication once, single factor denial, self enrollment, missing session denial, writer draft, publish denial, role escalation denial, categories denial, outsider denial, editor publish, immutable owner, public visibility, writer published edit denial, unpublish, admin roles' as verification;
rollback;
