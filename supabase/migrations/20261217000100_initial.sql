
begin;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete restrict,
 display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
 role text not null check (role in ('manager','employee')),
 manager_id uuid references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(),
 check ((role='manager' and manager_id is null) or
        (role='employee' and manager_id is not null and manager_id<>id))
);
create index profiles_manager_idx on public.profiles(manager_id);

create table public.reviews (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid not null references public.profiles(id) on delete restrict,
 manager_id uuid not null references public.profiles(id) on delete restrict,
 review_month date not null check(extract(day from review_month)=1),
 output_quality smallint not null check(output_quality between 1 and 5),
 attendance smallint not null check(attendance between 1 and 5),
 teamwork smallint not null check(teamwork between 1 and 5),
 comment text not null check(char_length(comment) between 1 and 1000 and btrim(comment)<>''),
 created_at timestamptz not null default now(),
 unique(employee_id, review_month),
 check(employee_id<>manager_id)
);
create index reviews_manager_month_idx on public.reviews(manager_id,review_month);

create function public.validate_review_insert() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.review_month > date_trunc('month', timezone('Asia/Kolkata',now()))::date then
   raise exception 'Future review month' using errcode='23514';
 end if;
 if not exists (
   select 1 from public.profiles e
   join public.profiles m on m.id=e.manager_id
   where e.id=new.employee_id and e.role='employee'
     and m.id=new.manager_id and m.role='manager'
 ) then
   raise exception 'Invalid manager assignment' using errcode='23514';
 end if;
 new.comment := regexp_replace(new.comment, '^[[:space:]]+|[[:space:]]+$', '', 'g');
 return new;
end $$;
create trigger validate_review before insert on public.reviews
for each row execute function public.validate_review_insert();

create table public.ai_cache (
 owner_id uuid not null references public.profiles(id) on delete cascade,
 feature text not null check(feature in ('coach','trends','team-insights')),
 scope_month date not null check(extract(day from scope_month)=1),
 evidence_hash text not null check(evidence_hash ~ '^[0-9a-f]{64}$'),
 model text not null check(char_length(model) between 1 and 100),
 prompt_version text not null check(char_length(prompt_version) between 1 and 30),
 output jsonb not null check(jsonb_typeof(output)='object' and octet_length(output::text)<=16384),
 signature text not null check(signature ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 primary key(owner_id,feature,scope_month,evidence_hash,model,prompt_version),
 check(expires_at>created_at and expires_at<=created_at+interval '24 hours')
);
create index ai_cache_expiry_idx on public.ai_cache(expires_at);
create table public.ai_quota (
 owner_id uuid not null references public.profiles(id) on delete cascade,
 bucket_start timestamptz not null,
 attempts integer not null check(attempts between 1 and 5),
 primary key(owner_id,bucket_start)
);

alter table public.profiles enable row level security;
alter table public.reviews enable row level security;
alter table public.ai_cache enable row level security;
alter table public.ai_quota enable row level security;
revoke all on public.profiles,public.reviews,public.ai_cache,public.ai_quota from anon,authenticated;
grant select on public.profiles,public.reviews to authenticated;
grant insert(employee_id,manager_id,review_month,output_quality,attendance,teamwork,comment)
 on public.reviews to authenticated;
grant select,insert,update on public.ai_cache to authenticated;

create policy profile_read on public.profiles for select to authenticated
 using(id=(select auth.uid()) or manager_id=(select auth.uid()));
create policy review_read on public.reviews for select to authenticated
 using(employee_id=(select auth.uid()) or
 exists(select 1 from public.profiles p where p.id=employee_id
 and p.manager_id=(select auth.uid()) and p.role='employee'));
create policy review_insert on public.reviews for insert to authenticated
 with check(manager_id=(select auth.uid()) and
 exists(select 1 from public.profiles m where m.id=(select auth.uid()) and m.role='manager')
 and exists(select 1 from public.profiles p where p.id=employee_id and p.role='employee'
 and p.manager_id=(select auth.uid())));
create policy cache_read on public.ai_cache for select to authenticated
 using(owner_id=(select auth.uid()));
create policy cache_insert on public.ai_cache for insert to authenticated
 with check(owner_id=(select auth.uid()));
create policy cache_update on public.ai_cache for update to authenticated
 using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));

-- Atomic fixed-window quota. No direct quota table privileges.
create function public.consume_ai_quota() returns boolean
language plpgsql security definer set search_path='' as $$
declare
  v_user uuid := auth.uid();
  v_bucket timestamptz := to_timestamp(floor(extract(epoch from now())/600)*600);
  v_count integer;
begin
  if v_user is null or not exists(select 1 from public.profiles where id=v_user) then
    return false;
  end if;
  insert into public.ai_quota(owner_id,bucket_start,attempts)
   values(v_user,v_bucket,1)
  on conflict(owner_id,bucket_start) do update
   set attempts=public.ai_quota.attempts+1
   where public.ai_quota.attempts<5
  returning attempts into v_count;
  return v_count is not null;
end $$;
revoke all on function public.consume_ai_quota() from public,anon;
grant execute on function public.consume_ai_quota() to authenticated;
commit;
