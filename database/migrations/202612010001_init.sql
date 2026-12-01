-- InternPath schema for Supabase Postgres.
-- Enable pgvector in the extensions schema for 384-dimensional embeddings.
create extension if not exists vector with schema extensions;

create table if not exists public.students (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  college text,
  course text,
  year_of_study integer check (year_of_study between 1 and 5),
  skills text[] not null default '{}',
  city text,
  home_area text,
  home_lat double precision,
  home_lng double precision,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company text not null,
  description text not null default '',
  stipend integer check (stipend is null or stipend >= 0),
  currency text not null default 'INR',
  duration_weeks integer not null check (duration_weeks > 0),
  work_mode text not null check (work_mode in ('remote', 'onsite', 'hybrid')),
  city text,
  lat double precision,
  lng double precision,
  start_hour time,
  end_hour time,
  skills text[] not null default '{}',
  level text not null check (level in ('beginner', 'stretch', 'advanced')),
  min_year integer check (min_year is null or min_year between 1 and 5),
  experience_required boolean not null default false,
  portfolio_required boolean not null default false,
  has_mentorship boolean not null default false,
  beginner_score smallint check (beginner_score is null or beginner_score between 0 and 100),
  supervisor_name text,
  deadline date,
  source_url text,
  is_sample boolean not null default false,
  trust_score numeric(4, 3) check (trust_score is null or trust_score between 0 and 1),
  embedding extensions.vector(384),
  search_document tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(company, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(array_to_string(skills, ' '), '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.city_traffic (
  city text primary key,
  minutes_per_10km_normal double precision check (minutes_per_10km_normal is null or minutes_per_10km_normal > 0),
  minutes_per_10km_peak double precision check (minutes_per_10km_peak is null or minutes_per_10km_peak > 0),
  source_url text,
  updated_at timestamptz not null default now()
);

create table if not exists public.college_rules (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  credits integer check (credits is null or credits >= 0),
  min_duration_weeks integer check (min_duration_weeks is null or min_duration_weeks > 0),
  earliest_semester integer check (earliest_semester is null or earliest_semester > 0),
  latest_semester integer check (latest_semester is null or latest_semester >= earliest_semester),
  requires_supervisor boolean not null default false,
  requires_report boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  status text not null default 'saved' check (status in ('saved', 'applied', 'interview', 'offer', 'completed')),
  applied_on date,
  interview_on timestamptz,
  approval_status text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, listing_id)
);

create table if not exists public.work_logs (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  log_date date not null default current_date,
  hours numeric(5, 2) not null check (hours > 0 and hours <= 24),
  summary text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.flags (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  reporter_id uuid references auth.users (id) on delete set null,
  reason text not null,
  source text not null check (source in ('auto', 'student')),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists listings_search_document_idx on public.listings using gin (search_document);
create index if not exists listings_skills_idx on public.listings using gin (skills);
create index if not exists listings_work_mode_idx on public.listings (work_mode);
create index if not exists listings_beginner_score_idx on public.listings (beginner_score desc);
create index if not exists listings_embedding_hnsw_idx on public.listings using hnsw (embedding extensions.vector_cosine_ops);
create index if not exists applications_student_status_idx on public.applications (student_id, status, updated_at desc);
create index if not exists work_logs_application_date_idx on public.work_logs (application_id, log_date desc);
create index if not exists chat_messages_student_created_idx on public.chat_messages (student_id, created_at);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.students (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

drop trigger if exists students_touch_updated_at on public.students;
create trigger students_touch_updated_at before update on public.students for each row execute function public.touch_updated_at();
drop trigger if exists listings_touch_updated_at on public.listings;
create trigger listings_touch_updated_at before update on public.listings for each row execute function public.touch_updated_at();
drop trigger if exists applications_touch_updated_at on public.applications;
create trigger applications_touch_updated_at before update on public.applications for each row execute function public.touch_updated_at();
drop trigger if exists college_rules_touch_updated_at on public.college_rules;
create trigger college_rules_touch_updated_at before update on public.college_rules for each row execute function public.touch_updated_at();

create or replace function public.search_internships(
  search_text text default null,
  work_mode_filter text default null,
  min_stipend integer default null,
  min_duration_weeks integer default null,
  max_duration_weeks integer default null,
  student_year integer default null,
  student_city text default null,
  student_skills text[] default '{}',
  result_limit integer default 40,
  query_embedding extensions.vector(384) default null
)
returns table (
  id uuid,
  title text,
  company text,
  description text,
  stipend integer,
  currency text,
  duration_weeks integer,
  work_mode text,
  city text,
  skills text[],
  level text,
  min_year integer,
  experience_required boolean,
  portfolio_required boolean,
  has_mentorship boolean,
  beginner_score smallint,
  source_url text,
  deadline date,
  is_sample boolean,
  trust_score numeric,
  relevance_score real,
  matched_skills text[],
  skills_to_learn text[]
)
language sql
stable
security invoker
set search_path = ''
as $$
  with query_parts as (
    select
      nullif(btrim(search_text), '') as clean_text,
      case when nullif(btrim(search_text), '') is null then null else websearch_to_tsquery('english', search_text) end as ts_query,
      lower(coalesce(student_city, '')) as clean_city,
      coalesce(student_skills, '{}') as known_skills,
      query_embedding as query_vector
  ),
  candidates as (
    select
      l.*,
      case
        when q.ts_query is null then 0.45::real
        else least(1.0, ts_rank_cd(l.search_document, q.ts_query) * 4)::real
      end as lexical_score,
      case
        when q.query_vector is not null and l.embedding is not null
          then greatest(0.0, 1.0 - (l.embedding <=> q.query_vector))::real
        else null::real
      end as semantic_score,
      case
        when cardinality(l.skills) = 0 then 0::real
        else (
          select count(*)::real / cardinality(l.skills)
          from unnest(l.skills) as required(required_skill)
          where exists (
          select 1 from unnest(q.known_skills) as known(known_skill)
            where lower(known.known_skill) = lower(required.required_skill)
          )
        )
      end as skill_score,
      case
        when l.work_mode = 'remote' then 1.0::real
        when q.clean_city <> '' and lower(coalesce(l.city, '')) = q.clean_city then 1.0::real
        else 0.5::real
      end as commute_score,
      coalesce(l.trust_score, 0.5)::real as listing_trust
    from public.listings l
    cross join query_parts q
    where (q.ts_query is null or l.search_document @@ q.ts_query)
      and (work_mode_filter is null or l.work_mode = work_mode_filter)
      and (min_stipend is null or coalesce(l.stipend, 0) >= min_stipend)
      and (min_duration_weeks is null or l.duration_weeks >= min_duration_weeks)
      and (max_duration_weeks is null or l.duration_weeks <= max_duration_weeks)
      and (student_year is null or l.min_year is null or l.min_year <= student_year)
  )
  select
    c.id, c.title, c.company, c.description, c.stipend, c.currency, c.duration_weeks,
    c.work_mode, c.city, c.skills, c.level, c.min_year, c.experience_required,
    c.portfolio_required, c.has_mentorship, c.beginner_score, c.source_url, c.deadline,
    c.is_sample, c.trust_score,
    (
      0.45 * coalesce(c.semantic_score, c.lexical_score) +
      0.25 * (coalesce(c.beginner_score, 50)::real / 100.0) +
      0.10 * c.skill_score +
      0.10 * c.commute_score +
      0.10 * c.listing_trust
    )::real as relevance_score,
    array(
      select required.required_skill from unnest(c.skills) as required(required_skill)
      where exists (
        select 1 from unnest(coalesce(student_skills, '{}')) as known(known_skill)
        where lower(known.known_skill) = lower(required.required_skill)
      )
    )::text[] as matched_skills,
    array(
      select required.required_skill from unnest(c.skills) as required(required_skill)
      where not exists (
        select 1 from unnest(coalesce(student_skills, '{}')) as known(known_skill)
        where lower(known.known_skill) = lower(required.required_skill)
      )
    )::text[] as skills_to_learn
  from candidates c
  order by relevance_score desc, c.created_at desc
  limit greatest(1, least(coalesce(result_limit, 40), 100));
$$;

alter table public.students enable row level security;
alter table public.listings enable row level security;
alter table public.city_traffic enable row level security;
alter table public.college_rules enable row level security;
alter table public.applications enable row level security;
alter table public.work_logs enable row level security;
alter table public.flags enable row level security;
alter table public.chat_messages enable row level security;

create policy "Students read their own profile" on public.students for select to authenticated using ((select auth.uid()) = id);
create policy "Students create their own profile" on public.students for insert to authenticated with check ((select auth.uid()) = id);
create policy "Students update their own profile" on public.students for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "Listings are readable" on public.listings for select to anon, authenticated using (true);
create policy "City traffic settings are readable" on public.city_traffic for select to anon, authenticated using (true);

create policy "Students manage their college rules" on public.college_rules for all to authenticated
  using ((select auth.uid()) = student_id) with check ((select auth.uid()) = student_id);
create policy "Students read their applications" on public.applications for select to authenticated
  using ((select auth.uid()) = student_id);
create policy "Students create their applications" on public.applications for insert to authenticated
  with check ((select auth.uid()) = student_id);
create policy "Students update their applications" on public.applications for update to authenticated
  using ((select auth.uid()) = student_id) with check ((select auth.uid()) = student_id);
create policy "Students remove their applications" on public.applications for delete to authenticated
  using ((select auth.uid()) = student_id);

create policy "Students manage work logs for their applications" on public.work_logs for all to authenticated
  using (exists (
    select 1 from public.applications a
    where a.id = application_id and a.student_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.applications a
    where a.id = application_id and a.student_id = (select auth.uid())
  ));
create policy "Students read their own flags" on public.flags for select to authenticated
  using ((select auth.uid()) = reporter_id);
create policy "Students report listings" on public.flags for insert to authenticated
  with check ((select auth.uid()) = reporter_id and source = 'student');
create policy "Students manage their chat history" on public.chat_messages for all to authenticated
  using ((select auth.uid()) = student_id) with check ((select auth.uid()) = student_id);

grant usage on schema public to anon, authenticated;
grant select on public.listings, public.city_traffic to anon, authenticated;
grant select, insert, update on public.students to authenticated;
grant select, insert, update, delete on public.college_rules, public.applications, public.work_logs to authenticated;
grant select, insert on public.flags to authenticated;
grant select, insert, update, delete on public.chat_messages to authenticated;
grant execute on function public.search_internships(text, text, integer, integer, integer, integer, text, text[], integer, extensions.vector) to anon, authenticated;
