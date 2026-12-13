-- ארבע דרכים — סכמת Supabase (שלב 4, החלטות 64–67).
-- מריצים פעם אחת ב-SQL Editor של Supabase. אפשר להריץ שוב: הכול idempotent.
--
-- עקרונות:
--   * anon (הדפדפן) יכול רק להכניס שורות ל-results ול-reports, ולעדכן prizeChoices בשורה שלו
--     דרך הפונקציה set_prize_choices, שמשווה token סודי שנוצר בדפדפן.
--   * anon לא יכול לקרוא את results ואת reports. הוא קורא רק את התצוגה community_stats:
--     התפלגויות מצטברות, בלי קוד ובלי כינויים.
--   * הבעלים קורא הכול מלוח הבקרה (Table Editor / SQL Editor), שרץ כ-postgres ועוקף RLS.
--   * בלי IP, בלי מייל ובלי שם בטבלאות.

-- ---------------------------------------------------------------------------
-- results: שורה לכל משתמש שסיים.
-- ---------------------------------------------------------------------------
create table if not exists public.results (
  id                uuid primary key,
  created_at        timestamptz not null default now(),
  -- סוד מהדפדפן לעדכון prizeChoices. anon לא יכול לקרוא אותו.
  edit_token        uuid not null,
  nickname          text not null check (char_length(nickname) between 1 and 60),
  -- ה-ChallengeResult המלא: כל הפתרונות, כל הניסיונות (כולל קוד שנפסל) וההסברים במילים.
  result            jsonb not null check (octet_length(result::text) <= 500000),
  prize_choices     jsonb check (prize_choices is null or octet_length(prize_choices::text) <= 10000),
  -- עמודות מסוכמות לשאילתות (src/community/summary.ts).
  archetype         text not null check (archetype in ('mathematician', 'logician', 'architect', 'pathfinder', 'explorer', 'conductor')),
  groups_count      smallint not null check (groups_count between 0 and 3),
  ideas_count       smallint not null check (ideas_count between 0 and 10),
  peak_level        text check (peak_level in ('direct', 'deep', 'creative', 'generalizing')),
  families          text[] not null default '{}' check (cardinality(families) <= 11),
  ideas             text[] not null default '{}' check (cardinality(ideas) <= 6),
  has_breakthrough  boolean not null default false,
  ai_declared_count smallint not null default 0 check (ai_declared_count >= 0),
  words_count       smallint not null default 0 check (words_count between 0 and 4),
  finished_early    boolean not null,
  total_ms          bigint not null check (total_ms >= 0)
);

create index if not exists results_created_at_idx on public.results (created_at desc);
create index if not exists results_families_idx on public.results using gin (families);

comment on table public.results is 'ארבע דרכים: תוצאה אנונימית לכל משתמש שסיים. בלי IP, מייל או שם.';

-- ---------------------------------------------------------------------------
-- reports: "המערכת טעתה כאן".
-- result_id מצביע על השורה של אותו אתגר, שנשמרת רק בסוף (ולכן בלי foreign key).
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  result_id   uuid,
  code        text not null check (char_length(code) <= 5000),
  verdict     jsonb check (verdict is null or octet_length(verdict::text) <= 50000),
  note        text not null check (char_length(note) between 1 and 1000)
);

create index if not exists reports_created_at_idx on public.reports (created_at desc);

comment on table public.reports is 'ארבע דרכים: דיווחי משתמשים על טעויות סיווג.';

-- ---------------------------------------------------------------------------
-- הרשאות ו-RLS
-- ---------------------------------------------------------------------------
alter table public.results enable row level security;
alter table public.reports enable row level security;

-- Supabase נותן ל-anon ול-authenticated הרשאות מלאות על טבלאות חדשות. מצמצמים להכנסה בלבד.
revoke all on table public.results from anon, authenticated;
revoke all on table public.reports from anon, authenticated;
grant insert on table public.results to anon, authenticated;
grant insert on table public.reports to anon, authenticated;

drop policy if exists "anon inserts results" on public.results;
create policy "anon inserts results" on public.results
  for insert to anon, authenticated
  with check (prize_choices is null);

drop policy if exists "anon inserts reports" on public.reports;
create policy "anon inserts reports" on public.reports
  for insert to anon, authenticated
  with check (true);

-- אין policy של select/update/delete: anon לא קורא, לא מעדכן ולא מוחק ישירות.

-- ---------------------------------------------------------------------------
-- עדכון prizeChoices בשורה של המשתמש בלבד (השוואת token).
-- ---------------------------------------------------------------------------
create or replace function public.set_prize_choices(p_id uuid, p_token uuid, p_choices jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  if p_choices is null or octet_length(p_choices::text) > 10000 then
    return false;
  end if;
  update public.results
     set prize_choices = p_choices,
         result = jsonb_set(result, '{prizeChoices}', p_choices, true)
   where id = p_id
     and edit_token = p_token;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function public.set_prize_choices(uuid, uuid, jsonb) from public;
grant execute on function public.set_prize_choices(uuid, uuid, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- community_stats: התפלגויות מצטברות בלבד. שורה אחת.
-- התצוגה רצה בהרשאות הבעלים (security_invoker = false), ולכן היא קוראת את results
-- גם כש-anon לא יכול. היא לא חושפת קוד, כינויים, tokens או מזהים.
-- combos: כמה משתתפים הגיעו לכל צירוף של משפחות ורעיונות — לחישוב מקוריות ואחוזון בדפדפן.
-- ---------------------------------------------------------------------------
create or replace view public.community_stats
with (security_invoker = false)
as
select
  (select count(*) from public.results)::integer as total,
  coalesce((
    select jsonb_object_agg(f, n) from (
      select f, count(*) as n from public.results r, unnest(r.families) as f group by f
    ) x
  ), '{}'::jsonb) as families,
  coalesce((
    select jsonb_object_agg(i, n) from (
      select i, count(*) as n from public.results r, unnest(r.ideas) as i group by i
    ) x
  ), '{}'::jsonb) as ideas,
  coalesce((
    select jsonb_object_agg(archetype, n) from (
      select archetype, count(*) as n from public.results group by archetype
    ) x
  ), '{}'::jsonb) as archetypes,
  coalesce((
    select jsonb_object_agg(level, n) from (
      select coalesce(peak_level, 'none') as level, count(*) as n from public.results group by 1
    ) x
  ), '{}'::jsonb) as peak_levels,
  coalesce((
    select jsonb_object_agg(g, n) from (
      select groups_count::text as g, count(*) as n from public.results group by 1
    ) x
  ), '{}'::jsonb) as groups_counts,
  coalesce((
    select jsonb_agg(jsonb_build_object('families', families, 'ideas', ideas, 'groups_count', groups_count, 'n', n)) from (
      select families, ideas, groups_count, count(*) as n from public.results group by families, ideas, groups_count
    ) x
  ), '[]'::jsonb) as combos;

revoke all on public.community_stats from anon, authenticated;
grant select on public.community_stats to anon, authenticated;
