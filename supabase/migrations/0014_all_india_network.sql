-- ============================================================================
-- BTECH CORNER — All-India Engineering Student Network Architecture (REPAIRED)
-- Migration: 0014_all_india_network.sql
-- Target: Supabase PostgreSQL 15+
--
-- Fully idempotent, transaction-wrapped rewrite safe for FRESH or PARTIALLY
-- migrated databases. Preserves all existing IDs, records, foreign keys, and
-- security controls.
--
-- Fixes applied over original 0014:
--   1. Transaction wrapper (BEGIN ... COMMIT) prevents partial half-applied states.
--   2. Preflight checks fail fast with clear messages if core prerequisites
--      (0001..0011) are missing.
--   3. Safe idempotent seeding for indian_states, indian_cities, colleges, and
--      branches using WHERE NOT EXISTS matching both code/slug AND normalized
--      names — prevents "indian_states_name_unique" & duplicate-key errors.
--   4. Replaces illegal PostgreSQL `UPDATE ... FROM ... LEFT JOIN ... c.city`
--      with two valid correlated UPDATE statements preserving existing state_id.
--   5. Adds missing profiles.username / profiles.skills compatibility guards in
--      case migration 0013 was skipped or partially applied.
--   6. Preserves & hardens protect_profile_privileged_columns() (no regression on
--      email_verified, id, created_at, college_id, branch_id, semester_id,
--      academic_year, admin vs super_admin hierarchy, and NO pg_trigger_depth()
--      bypass).
--   7. Pins `set search_path = ''` with fully schema-qualified references on all
--      functions introduced/updated here, and revokes PUBLIC/anon EXECUTE on
--      internal trigger/sync functions.
--   8. Enforces strict RLS & least-privilege grants across all 12 tables, with
--      explicit `to anon` vs `to authenticated` SELECT policy splits.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 0. Preflight Checks (Fail fast with clear errors if core schema is missing)
-- ----------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.colleges') is null then
    raise exception 'Preflight failed: public.colleges does not exist. Apply migrations 0001..0011 first.';
  end if;
  if to_regclass('public.branches') is null then
    raise exception 'Preflight failed: public.branches does not exist. Apply migrations 0001..0011 first.';
  end if;
  if to_regclass('public.profiles') is null then
    raise exception 'Preflight failed: public.profiles does not exist. Apply migrations 0001..0011 first.';
  end if;
  if to_regclass('public.student_private_details') is null then
    raise exception 'Preflight failed: public.student_private_details does not exist. Apply migrations 0001..0011 first.';
  end if;
  if to_regclass('public.discussions') is null then
    raise exception 'Preflight failed: public.discussions does not exist. Apply migrations 0001..0011 first.';
  end if;
  if to_regclass('public.comments') is null then
    raise exception 'Preflight failed: public.comments does not exist. Apply migration 0007_phase4_contributors_and_community.sql first.';
  end if;
  if to_regclass('public.user_preferences') is null then
    raise exception 'Preflight failed: public.user_preferences does not exist. Apply migrations 0001..0011 first.';
  end if;
  if to_regprocedure('public.handle_updated_at()') is null then
    raise exception 'Preflight failed: public.handle_updated_at() does not exist. Apply migration 0001_phase2_core_schema.sql first.';
  end if;
  if to_regprocedure('public.current_user_role()') is null then
    raise exception 'Preflight failed: public.current_user_role() does not exist. Apply migrations 0001..0008 first.';
  end if;
  if to_regprocedure('public.is_admin_role()') is null then
    raise exception 'Preflight failed: public.is_admin_role() does not exist. Apply migration 0008_super_admin_control_center.sql first.';
  end if;
  if to_regprocedure('public.is_staff_role()') is null then
    raise exception 'Preflight failed: public.is_staff_role() does not exist. Apply migration 0008_super_admin_control_center.sql first.';
  end if;
end
$$;

-- ----------------------------------------------------------------------------
-- 1. Nationwide Geo & Centralized Indian Colleges Directory
-- ----------------------------------------------------------------------------

create table if not exists public.indian_states (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  is_ut boolean not null default false,
  region text not null default 'India',
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Ensure columns exist even if indian_states was created partially earlier
alter table public.indian_states
  add column if not exists is_ut boolean not null default false,
  add column if not exists region text not null default 'India',
  add column if not exists display_order integer not null default 0,
  add column if not exists created_at timestamptz not null default now();

create table if not exists public.indian_cities (
  id uuid primary key default gen_random_uuid(),
  state_id uuid not null references public.indian_states(id) on delete cascade,
  name text not null,
  slug text not null,
  created_at timestamptz not null default now(),
  unique (state_id, slug)
);

alter table public.indian_cities
  add column if not exists created_at timestamptz not null default now();

create index if not exists idx_indian_cities_state
  on public.indian_cities (state_id, name);

-- Seed all 28 Indian States + 8 Union Territories WITHOUT colliding on either
-- code OR name (preserves existing IDs & handles custom unique constraint names).
with state_seed(code, name, is_ut, region, display_order) as (
  values
    ('AP', 'Andhra Pradesh', false, 'South', 1),
    ('AR', 'Arunachal Pradesh', false, 'Northeast', 2),
    ('AS', 'Assam', false, 'Northeast', 3),
    ('BR', 'Bihar', false, 'East', 4),
    ('CG', 'Chhattisgarh', false, 'Central', 5),
    ('GA', 'Goa', false, 'West', 6),
    ('GJ', 'Gujarat', false, 'West', 7),
    ('HR', 'Haryana', false, 'North', 8),
    ('HP', 'Himachal Pradesh', false, 'North', 9),
    ('JH', 'Jharkhand', false, 'East', 10),
    ('KA', 'Karnataka', false, 'South', 11),
    ('KL', 'Kerala', false, 'South', 12),
    ('MP', 'Madhya Pradesh', false, 'Central', 13),
    ('MH', 'Maharashtra', false, 'West', 14),
    ('MN', 'Manipur', false, 'Northeast', 15),
    ('ML', 'Meghalaya', false, 'Northeast', 16),
    ('MZ', 'Mizoram', false, 'Northeast', 17),
    ('NL', 'Nagaland', false, 'Northeast', 18),
    ('OD', 'Odisha', false, 'East', 19),
    ('PB', 'Punjab', false, 'North', 20),
    ('RJ', 'Rajasthan', false, 'North', 21),
    ('SK', 'Sikkim', false, 'Northeast', 22),
    ('TN', 'Tamil Nadu', false, 'South', 23),
    ('TG', 'Telangana', false, 'South', 24),
    ('TR', 'Tripura', false, 'Northeast', 25),
    ('UP', 'Uttar Pradesh', false, 'North', 26),
    ('UK', 'Uttarakhand', false, 'North', 27),
    ('WB', 'West Bengal', false, 'East', 28),
    ('AN', 'Andaman and Nicobar Islands', true, 'Islands', 29),
    ('CH', 'Chandigarh', true, 'North', 30),
    ('DN', 'Dadra and Nagar Haveli and Daman and Diu', true, 'West', 31),
    ('DL', 'Delhi', true, 'North', 32),
    ('JK', 'Jammu and Kashmir', true, 'North', 33),
    ('LA', 'Ladakh', true, 'North', 34),
    ('LD', 'Lakshadweep', true, 'Islands', 35),
    ('PY', 'Puducherry', true, 'South', 36)
)
insert into public.indian_states (code, name, is_ut, region, display_order)
select v.code, v.name, v.is_ut, v.region, v.display_order
from state_seed v
where not exists (
  select 1
  from public.indian_states s
  where upper(trim(s.code)) = upper(trim(v.code))
     or lower(trim(s.name)) = lower(trim(v.name))
);

-- Safely refresh non-unique metadata on existing rows matched by name or code
with state_seed(code, name, is_ut, region, display_order) as (
  values
    ('AP', 'Andhra Pradesh', false, 'South', 1),
    ('AR', 'Arunachal Pradesh', false, 'Northeast', 2),
    ('AS', 'Assam', false, 'Northeast', 3),
    ('BR', 'Bihar', false, 'East', 4),
    ('CG', 'Chhattisgarh', false, 'Central', 5),
    ('GA', 'Goa', false, 'West', 6),
    ('GJ', 'Gujarat', false, 'West', 7),
    ('HR', 'Haryana', false, 'North', 8),
    ('HP', 'Himachal Pradesh', false, 'North', 9),
    ('JH', 'Jharkhand', false, 'East', 10),
    ('KA', 'Karnataka', false, 'South', 11),
    ('KL', 'Kerala', false, 'South', 12),
    ('MP', 'Madhya Pradesh', false, 'Central', 13),
    ('MH', 'Maharashtra', false, 'West', 14),
    ('MN', 'Manipur', false, 'Northeast', 15),
    ('ML', 'Meghalaya', false, 'Northeast', 16),
    ('MZ', 'Mizoram', false, 'Northeast', 17),
    ('NL', 'Nagaland', false, 'Northeast', 18),
    ('OD', 'Odisha', false, 'East', 19),
    ('PB', 'Punjab', false, 'North', 20),
    ('RJ', 'Rajasthan', false, 'North', 21),
    ('SK', 'Sikkim', false, 'Northeast', 22),
    ('TN', 'Tamil Nadu', false, 'South', 23),
    ('TG', 'Telangana', false, 'South', 24),
    ('TR', 'Tripura', false, 'Northeast', 25),
    ('UP', 'Uttar Pradesh', false, 'North', 26),
    ('UK', 'Uttarakhand', false, 'North', 27),
    ('WB', 'West Bengal', false, 'East', 28),
    ('AN', 'Andaman and Nicobar Islands', true, 'Islands', 29),
    ('CH', 'Chandigarh', true, 'North', 30),
    ('DN', 'Dadra and Nagar Haveli and Daman and Diu', true, 'West', 31),
    ('DL', 'Delhi', true, 'North', 32),
    ('JK', 'Jammu and Kashmir', true, 'North', 33),
    ('LA', 'Ladakh', true, 'North', 34),
    ('LD', 'Lakshadweep', true, 'Islands', 35),
    ('PY', 'Puducherry', true, 'South', 36)
)
update public.indian_states s
set
  is_ut = v.is_ut,
  region = v.region,
  display_order = v.display_order
from state_seed v
where (upper(trim(s.code)) = upper(trim(v.code)) or lower(trim(s.name)) = lower(trim(v.name)))
  and (
    s.is_ut is distinct from v.is_ut
    or s.region is distinct from v.region
    or s.display_order is distinct from v.display_order
  );

-- Seed major Indian engineering cities idempotently (matches by state name or code,
-- and skips if same slug OR same city name already exists for that state)
with city_seed(state_code, state_name, city_name, city_slug) as (
  values
    ('MP', 'Madhya Pradesh', 'Indore', 'indore'),
    ('MP', 'Madhya Pradesh', 'Bhopal', 'bhopal'),
    ('MP', 'Madhya Pradesh', 'Jabalpur', 'jabalpur'),
    ('MP', 'Madhya Pradesh', 'Gwalior', 'gwalior'),
    ('MP', 'Madhya Pradesh', 'Ujjain', 'ujjain'),
    ('DL', 'Delhi', 'New Delhi', 'new-delhi'),
    ('DL', 'Delhi', 'Delhi', 'delhi'),
    ('MH', 'Maharashtra', 'Mumbai', 'mumbai'),
    ('MH', 'Maharashtra', 'Pune', 'pune'),
    ('MH', 'Maharashtra', 'Nagpur', 'nagpur'),
    ('MH', 'Maharashtra', 'Nashik', 'nashik'),
    ('KA', 'Karnataka', 'Bengaluru', 'bengaluru'),
    ('KA', 'Karnataka', 'Surathkal', 'surathkal'),
    ('KA', 'Karnataka', 'Mysuru', 'mysuru'),
    ('KA', 'Karnataka', 'Manipal', 'manipal'),
    ('TN', 'Tamil Nadu', 'Chennai', 'chennai'),
    ('TN', 'Tamil Nadu', 'Coimbatore', 'coimbatore'),
    ('TN', 'Tamil Nadu', 'Tiruchirappalli', 'tiruchirappalli'),
    ('TN', 'Tamil Nadu', 'Vellore', 'vellore'),
    ('TG', 'Telangana', 'Hyderabad', 'hyderabad'),
    ('TG', 'Telangana', 'Warangal', 'warangal'),
    ('AP', 'Andhra Pradesh', 'Visakhapatnam', 'visakhapatnam'),
    ('AP', 'Andhra Pradesh', 'Vijayawada', 'vijayawada'),
    ('AP', 'Andhra Pradesh', 'Tirupati', 'tirupati'),
    ('UP', 'Uttar Pradesh', 'Kanpur', 'kanpur'),
    ('UP', 'Uttar Pradesh', 'Lucknow', 'lucknow'),
    ('UP', 'Uttar Pradesh', 'Varanasi', 'varanasi'),
    ('UP', 'Uttar Pradesh', 'Prayagraj', 'prayagraj'),
    ('UP', 'Uttar Pradesh', 'Noida', 'noida'),
    ('UP', 'Uttar Pradesh', 'Greater Noida', 'greater-noida'),
    ('UK', 'Uttarakhand', 'Roorkee', 'roorkee'),
    ('UK', 'Uttarakhand', 'Dehradun', 'dehradun'),
    ('WB', 'West Bengal', 'Kolkata', 'kolkata'),
    ('WB', 'West Bengal', 'Kharagpur', 'kharagpur'),
    ('WB', 'West Bengal', 'Durgapur', 'durgapur'),
    ('GJ', 'Gujarat', 'Ahmedabad', 'ahmedabad'),
    ('GJ', 'Gujarat', 'Gandhinagar', 'gandhinagar'),
    ('GJ', 'Gujarat', 'Surat', 'surat'),
    ('GJ', 'Gujarat', 'Vadodara', 'vadodara'),
    ('RJ', 'Rajasthan', 'Jaipur', 'jaipur'),
    ('RJ', 'Rajasthan', 'Pilani', 'pilani'),
    ('RJ', 'Rajasthan', 'Jodhpur', 'jodhpur'),
    ('RJ', 'Rajasthan', 'Kota', 'kota'),
    ('PB', 'Punjab', 'Patiala', 'patiala'),
    ('PB', 'Punjab', 'Jalandhar', 'jalandhar'),
    ('PB', 'Punjab', 'Mohali', 'mohali'),
    ('CH', 'Chandigarh', 'Chandigarh', 'chandigarh'),
    ('HR', 'Haryana', 'Kurukshetra', 'kurukshetra'),
    ('HR', 'Haryana', 'Gurugram', 'gurugram'),
    ('HP', 'Himachal Pradesh', 'Hamirpur', 'hamirpur'),
    ('HP', 'Himachal Pradesh', 'Mandi', 'mandi'),
    ('HP', 'Himachal Pradesh', 'Shimla', 'shimla'),
    ('KL', 'Kerala', 'Kozhikode', 'kozhikode'),
    ('KL', 'Kerala', 'Kochi', 'kochi'),
    ('KL', 'Kerala', 'Thiruvananthapuram', 'thiruvananthapuram'),
    ('OD', 'Odisha', 'Rourkela', 'rourkela'),
    ('OD', 'Odisha', 'Bhubaneswar', 'bhubaneswar'),
    ('BR', 'Bihar', 'Patna', 'patna'),
    ('BR', 'Bihar', 'Muzaffarpur', 'muzaffarpur'),
    ('JH', 'Jharkhand', 'Dhanbad', 'dhanbad'),
    ('JH', 'Jharkhand', 'Ranchi', 'ranchi'),
    ('JH', 'Jharkhand', 'Jamshedpur', 'jamshedpur'),
    ('CG', 'Chhattisgarh', 'Raipur', 'raipur'),
    ('CG', 'Chhattisgarh', 'Bhilai', 'bhilai'),
    ('AS', 'Assam', 'Guwahati', 'guwahati'),
    ('AS', 'Assam', 'Silchar', 'silchar'),
    ('GA', 'Goa', 'Ponda', 'ponda'),
    ('GA', 'Goa', 'Panaji', 'panaji'),
    ('JK', 'Jammu and Kashmir', 'Srinagar', 'srinagar'),
    ('JK', 'Jammu and Kashmir', 'Jammu', 'jammu'),
    ('LA', 'Ladakh', 'Leh', 'leh'),
    ('PY', 'Puducherry', 'Puducherry', 'puducherry'),
    ('TR', 'Tripura', 'Agartala', 'agartala'),
    ('MN', 'Manipur', 'Imphal', 'imphal'),
    ('ML', 'Meghalaya', 'Shillong', 'shillong'),
    ('MZ', 'Mizoram', 'Aizawl', 'aizawl'),
    ('NL', 'Nagaland', 'Dimapur', 'dimapur'),
    ('AR', 'Arunachal Pradesh', 'Yupia', 'yupia'),
    ('SK', 'Sikkim', 'Gangtok', 'gangtok'),
    ('AN', 'Andaman and Nicobar Islands', 'Sri Vijaya Puram', 'port-blair'),
    ('DN', 'Dadra and Nagar Haveli and Daman and Diu', 'Silvassa', 'silvassa'),
    ('LD', 'Lakshadweep', 'Kavaratti', 'kavaratti')
)
insert into public.indian_cities (state_id, name, slug)
select s.id, cs.city_name, cs.city_slug
from city_seed cs
join public.indian_states s
  on upper(trim(s.code)) = upper(trim(cs.state_code))
  or lower(trim(s.name)) = lower(trim(cs.state_name))
where not exists (
  select 1
  from public.indian_cities ct
  where ct.state_id = s.id
    and (
      lower(trim(ct.slug)) = lower(trim(cs.city_slug))
      or lower(trim(ct.name)) = lower(trim(cs.city_name))
    )
);

-- Extend public.colleges for nationwide directory + duplicate prevention
alter table public.colleges
  add column if not exists country text not null default 'India',
  add column if not exists state_id uuid references public.indian_states(id) on delete set null,
  add column if not exists city_id uuid references public.indian_cities(id) on delete set null,
  add column if not exists website_url text,
  add column if not exists logo_path text,
  add column if not exists logo_url text,
  add column if not exists college_type text not null default 'Engineering Institute',
  add column if not exists approval_status text not null default 'approved',
  add column if not exists normalized_name text,
  add column if not exists description text not null default '',
  add column if not exists merged_into_id uuid references public.colleges(id) on delete set null;

-- Add approval_status check constraint idempotently if missing
do $$
begin
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'colleges'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%approval_status%'
  ) then
    alter table public.colleges
      add constraint chk_colleges_approval_status
      check (approval_status in ('pending', 'approved', 'rejected', 'merged'));
  end if;
end
$$;

update public.colleges
set normalized_name = regexp_replace(lower(trim(name)), '[^a-z0-9]+', ' ', 'g')
where normalized_name is null;

create unique index if not exists uq_colleges_approved_norm_loc
  on public.colleges (normalized_name, lower(city), lower(state))
  where approval_status = 'approved' and normalized_name is not null;

create index if not exists idx_colleges_state_city_approved
  on public.colleges (state, city, approval_status, is_active);

-- Trigger to auto-maintain colleges.normalized_name safely
create or replace function public.sync_college_normalized_name()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.normalized_name := pg_catalog.regexp_replace(
    pg_catalog.lower(pg_catalog.btrim(new.name)),
    '[^a-z0-9]+',
    ' ',
    'g'
  );
  return new;
end;
$$;

revoke all on function public.sync_college_normalized_name() from public, anon, authenticated;
grant execute on function public.sync_college_normalized_name() to service_role;

drop trigger if exists trg_colleges_normalized_name on public.colleges;
create trigger trg_colleges_normalized_name
before insert or update on public.colleges
for each row execute function public.sync_college_normalized_name();

-- Seed nationwide engineering colleges without duplicating existing code OR (name, city, state)
with college_seed(code, name, short_name, city, state, country, website_url, college_type, approval_status, description, is_active) as (
  values
    ('IIT-B', 'Indian Institute of Technology Bombay', 'IIT Bombay', 'Mumbai', 'Maharashtra', 'India', 'https://www.iitb.ac.in', 'IIT', 'approved', 'Premier institute of engineering education and deep-tech research in Powai, Mumbai.', true),
    ('IIT-D', 'Indian Institute of Technology Delhi', 'IIT Delhi', 'New Delhi', 'Delhi', 'India', 'https://home.iitd.ac.in', 'IIT', 'approved', 'Leading national institute of engineering, innovation, and entrepreneurship in New Delhi.', true),
    ('IIT-M', 'Indian Institute of Technology Madras', 'IIT Madras', 'Chennai', 'Tamil Nadu', 'India', 'https://www.iitm.ac.in', 'IIT', 'approved', 'Renowned research and engineering institution with thriving student startup ecosystem.', true),
    ('IIT-K', 'Indian Institute of Technology Kanpur', 'IIT Kanpur', 'Kanpur', 'Uttar Pradesh', 'India', 'https://www.iitk.ac.in', 'IIT', 'approved', 'Institute of National Importance advancing core computer science, aerospace, and engineering.', true),
    ('IIT-KGP', 'Indian Institute of Technology Kharagpur', 'IIT Kharagpur', 'Kharagpur', 'West Bengal', 'India', 'https://www.iitkgp.ac.in', 'IIT', 'approved', 'India''s first IIT fostering multidisciplinary student communities and open-source culture.', true),
    ('IIT-R', 'Indian Institute of Technology Roorkee', 'IIT Roorkee', 'Roorkee', 'Uttarakhand', 'India', 'https://www.iitr.ac.in', 'IIT', 'approved', 'Historic engineering university driving software, civil, and AI research.', true),
    ('IIT-G', 'Indian Institute of Technology Guwahati', 'IIT Guwahati', 'Guwahati', 'Assam', 'India', 'https://www.iitg.ac.in', 'IIT', 'approved', 'Northeast India''s flagship technical university beside the Brahmaputra.', true),
    ('IIT-H', 'Indian Institute of Technology Hyderabad', 'IIT Hyderabad', 'Hyderabad', 'Telangana', 'India', 'https://www.iith.ac.in', 'IIT', 'approved', 'Modern research-led IIT pioneering AI, design, and fractal academics.', true),
    ('IIT-I', 'Indian Institute of Technology Indore', 'IIT Indore', 'Indore', 'Madhya Pradesh', 'India', 'https://www.iiti.ac.in', 'IIT', 'approved', 'Rapidly growing central Indian IIT recognized for competitive programming and engineering research.', true),
    ('NIT-T', 'National Institute of Technology Tiruchirappalli', 'NIT Trichy', 'Tiruchirappalli', 'Tamil Nadu', 'India', 'https://www.nitt.edu', 'NIT', 'approved', 'Flagship NIT known for technical fests, systems engineering, and collaborative student clubs.', true),
    ('NIT-K', 'National Institute of Technology Karnataka Surathkal', 'NIT Surathkal', 'Surathkal', 'Karnataka', 'India', 'https://www.nitk.ac.in', 'NIT', 'approved', 'Coastal engineering institute renowned for IEEE, open-source, and product engineering.', true),
    ('NIT-W', 'National Institute of Technology Warangal', 'NIT Warangal', 'Warangal', 'Telangana', 'India', 'https://www.nitw.ac.in', 'NIT', 'approved', 'One of India''s oldest NITs with strong peer coding and robotics communities.', true),
    ('MANIT-BPL', 'Maulana Azad National Institute of Technology Bhopal', 'MANIT Bhopal', 'Bhopal', 'Madhya Pradesh', 'India', 'https://www.manit.ac.in', 'NIT', 'approved', 'Central India NIT empowering undergraduate engineering builds and innovation.', true),
    ('IIIT-H', 'International Institute of Information Technology Hyderabad', 'IIIT Hyderabad', 'Hyderabad', 'Telangana', 'India', 'https://www.iiit.ac.in', 'IIIT', 'approved', 'Research university celebrated globally for AI, systems, and GSoC contributors.', true),
    ('IIIT-A', 'Indian Institute of Information Technology Allahabad', 'IIIT Allahabad', 'Prayagraj', 'Uttar Pradesh', 'India', 'https://www.iiita.ac.in', 'IIIT', 'approved', 'National IT research institute with active competitive coding and security guilds.', true),
    ('DTU-DL', 'Delhi Technological University', 'DTU Delhi', 'New Delhi', 'Delhi', 'India', 'https://www.dtu.ac.in', 'State University', 'approved', 'Premier Delhi engineering university with vibrant hackathons and technical societies.', true),
    ('NSUT-DL', 'Netaji Subhas University of Technology', 'NSUT Delhi', 'New Delhi', 'Delhi', 'India', 'https://www.nsut.ac.in', 'State University', 'approved', 'Top Delhi technical campus building software, robotics, and IEEE student teams.', true),
    ('BITS-PIL', 'Birla Institute of Technology and Science Pilani', 'BITS Pilani', 'Pilani', 'Rajasthan', 'India', 'https://www.bits-pilani.ac.in', 'Private University', 'approved', 'All-India residential engineering university known for startups and Apogee tech fest.', true),
    ('VIT-VEL', 'Vellore Institute of Technology', 'VIT Vellore', 'Vellore', 'Tamil Nadu', 'India', 'https://vit.ac.in', 'Private University', 'approved', 'Large multidisciplinary engineering campus hosting nationwide hackathons and student chapters.', true),
    ('COEP-PUN', 'COEP Technological University Pune', 'COEP Pune', 'Pune', 'Maharashtra', 'India', 'https://www.coeptech.ac.in', 'Autonomous Institute', 'approved', 'Historic autonomous engineering university in Maharashtra driving satellite and EV teams.', true),
    ('VJTI-MUM', 'Veermata Jijabai Technological Institute', 'VJTI Mumbai', 'Mumbai', 'Maharashtra', 'India', 'https://vjti.ac.in', 'Autonomous Institute', 'approved', 'Mumbai''s premier autonomous technical institute with strong software and mechanical talent.', true),
    ('JU-KOL', 'Jadavpur University Faculty of Engineering and Technology', 'Jadavpur University', 'Kolkata', 'West Bengal', 'India', 'https://jadavpuruniversity.in', 'State University', 'approved', 'Eastern India research-intensive university noted for open-source and engineering excellence.', true),
    ('RVCE-BLR', 'R.V. College of Engineering Bengaluru', 'RVCE Bengaluru', 'Bengaluru', 'Karnataka', 'India', 'https://www.rvce.edu.in', 'Autonomous Institute', 'approved', 'Bengaluru autonomous college deeply connected to India''s startup and cloud ecosystem.', true),
    ('SGSITS-IND', 'Shri Govindram Seksaria Institute of Technology and Science', 'SGSITS Indore', 'Indore', 'Madhya Pradesh', 'India', 'https://www.sgsits.ac.in', 'Autonomous Institute', 'approved', 'Leading autonomous technical institute in Indore supporting B.Tech, M.Tech, and research.', true),
    ('IET-IND', 'Institute of Engineering and Technology DAVV Indore', 'IET DAVV Indore', 'Indore', 'Madhya Pradesh', 'India', 'https://www.ietdavv.edu.in', 'State University', 'approved', 'University engineering institute in Indore building collaborative coding communities.', true),
    ('MNIT-JPR', 'Malaviya National Institute of Technology Jaipur', 'MNIT Jaipur', 'Jaipur', 'Rajasthan', 'India', 'https://www.mnit.ac.in', 'NIT', 'approved', 'National technical campus in Rajasthan powering innovation, cybersecurity, and civil engineering.', true),
    ('PEC-CHD', 'Punjab Engineering College Chandigarh', 'PEC Chandigarh', 'Chandigarh', 'Chandigarh', 'India', 'https://pec.ac.in', 'Autonomous Institute', 'approved', 'Deemed engineering university in Chandigarh recognized for ACM/IEEE communities.', true),
    ('NIT-RKL', 'National Institute of Technology Rourkela', 'NIT Rourkela', 'Rourkela', 'Odisha', 'India', 'https://www.nitrkl.ac.in', 'NIT', 'approved', 'Research-driven eastern NIT fostering aerospace, AI, and full-stack student builders.', true),
    ('DAIICT-GN', 'Dhirubhai Ambani Institute of Information and Communication Technology', 'DAIICT Gandhinagar', 'Gandhinagar', 'Gujarat', 'India', 'https://www.daiict.ac.in', 'Private University', 'approved', 'ICT and computer engineering university in Gujarat with strong ACM-ICPC culture.', true),
    ('CET-TVM', 'College of Engineering Trivandrum', 'CET Trivandrum', 'Thiruvananthapuram', 'Kerala', 'India', 'https://www.cet.ac.in', 'Autonomous Institute', 'approved', 'Kerala''s flagship government engineering college fostering FOSS and startup labs.', true),
    ('BIT-PAT', 'National Institute of Technology Patna', 'NIT Patna', 'Patna', 'Bihar', 'India', 'https://www.nitp.ac.in', 'NIT', 'approved', 'Historic Ganga-bank engineering institute driving modern software and electronics teams.', true),
    ('NIT-RPR', 'National Institute of Technology Raipur', 'NIT Raipur', 'Raipur', 'Chhattisgarh', 'India', 'https://www.nitrr.ac.in', 'NIT', 'approved', 'Central-east NIT cultivating open-source developers and engineering societies.', true)
)
insert into public.colleges (code, name, short_name, city, state, country, website_url, college_type, approval_status, description, is_active)
select v.code, v.name, v.short_name, v.city, v.state, v.country, v.website_url, v.college_type, v.approval_status, v.description, v.is_active
from college_seed v
where not exists (
  select 1
  from public.colleges existing
  where upper(trim(existing.code)) = upper(trim(v.code))
     or (
       existing.approval_status = 'approved'
       and existing.normalized_name = regexp_replace(lower(trim(v.name)), '[^a-z0-9]+', ' ', 'g')
       and lower(trim(existing.city)) = lower(trim(v.city))
       and lower(trim(existing.state)) = lower(trim(v.state))
     )
);

-- FIXED: Two valid PostgreSQL UPDATE statements (original LEFT JOIN referencing
-- target alias `c` failed with "invalid reference to FROM-clause entry for table c")
update public.colleges c
set state_id = s.id
from public.indian_states s
where lower(trim(c.state)) = lower(trim(s.name))
  and c.state_id is null;

update public.colleges c
set city_id = ct.id
from public.indian_cities ct
where ct.state_id = c.state_id
  and lower(trim(ct.name)) = lower(trim(c.city))
  and c.city_id is null;

-- Ensure every approved college has core engineering branches in public.branches
with default_branches(code, name, short_name, display_order) as (
  values
    ('CSE', 'Computer Science & Engineering', 'CSE', 1),
    ('CSE-AIML', 'CSE (AI & Machine Learning)', 'CSE AI & ML', 2),
    ('CSE-CYB', 'CSE (Cybersecurity)', 'CSE Cyber', 3),
    ('IT', 'Information Technology', 'IT', 4),
    ('ECE', 'Electronics & Communication', 'ECE', 5),
    ('EE', 'Electrical Engineering', 'EE', 6),
    ('ME', 'Mechanical Engineering', 'ME', 7),
    ('CE', 'Civil Engineering', 'CE', 8)
)
insert into public.branches (college_id, code, name, short_name, total_semesters, is_active, display_order)
select c.id, db.code, db.name, db.short_name, 8, true, db.display_order
from public.colleges c
cross join default_branches db
where c.approval_status = 'approved'
  and c.is_active = true
  and not exists (
    select 1
    from public.branches b
    where b.college_id = c.id
      and upper(trim(b.code)) = upper(trim(db.code))
  );

-- College Departments table (structured metadata per college)
create table if not exists public.college_departments (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  code text not null,
  name text not null,
  degree_type text not null default 'B.Tech'
    check (degree_type in ('B.Tech', 'B.E.', 'Diploma', 'M.Tech', 'Other Engineering')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (college_id, code, degree_type)
);

-- Student-submitted "My college is not listed" queue
create table if not exists public.college_requests (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid references public.profiles(id) on delete set null,
  requester_email text,
  college_name text not null check (char_length(trim(college_name)) between 3 and 160),
  short_name text not null default '',
  country text not null default 'India',
  state text not null check (char_length(trim(state)) >= 2),
  city text not null check (char_length(trim(city)) >= 2),
  college_type text not null default 'Engineering Institute',
  website_url text,
  supporting_info text not null default '' check (char_length(supporting_info) <= 1500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'merged')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_note text,
  created_college_id uuid references public.colleges(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_college_requests_status
  on public.college_requests (status, created_at desc);

drop trigger if exists trg_college_requests_updated_at on public.college_requests;
create trigger trg_college_requests_updated_at
before update on public.college_requests
for each row execute function public.handle_updated_at();

-- Official College Representatives (restricted strictly to verified accounts)
create table if not exists public.college_representatives (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default 'Official College Representative',
  is_active boolean not null default true,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (college_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 2. Extended Student Profiles, Follows, Certificates & Optional Verification
-- ----------------------------------------------------------------------------

-- Include username & skills defensively in case migration 0013 was skipped
alter table public.profiles
  add column if not exists username text,
  add column if not exists skills text[] not null default '{}',
  add column if not exists cover_path text,
  add column if not exists cover_image_url text,
  add column if not exists course_type text not null default 'B.Tech',
  add column if not exists degree_name text not null default 'Bachelor of Technology',
  add column if not exists department_name text not null default '',
  add column if not exists graduation_year smallint,
  add column if not exists country text not null default 'India',
  add column if not exists state_name text,
  add column if not exists city_name text,
  add column if not exists interests text[] not null default '{}',
  add column if not exists is_verified boolean not null default false,
  add column if not exists verified_method text,
  add column if not exists verified_at timestamptz,
  add column if not exists followers_count integer not null default 0,
  add column if not exists following_count integer not null default 0;

create unique index if not exists idx_profiles_username_unique
  on public.profiles (lower(username))
  where username is not null;

-- Add course_type / follow-count checks idempotently
do $$
begin
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'profiles'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%course_type%'
  ) then
    alter table public.profiles
      add constraint chk_profiles_course_type
      check (course_type in ('B.Tech', 'B.E.', 'Diploma', 'M.Tech', 'Other Engineering'));
  end if;
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'profiles'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%followers_count%'
  ) then
    alter table public.profiles
      add constraint chk_profiles_followers_nonneg check (followers_count >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'profiles'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%following_count%'
  ) then
    alter table public.profiles
      add constraint chk_profiles_following_nonneg check (following_count >= 0);
  end if;
end
$$;

-- Make contact_number & enrollment_number optional while preserving uniqueness when set
do $$
declare
  c_name text;
begin
  alter table public.student_private_details
    alter column contact_number drop not null,
    alter column enrollment_number drop not null;

  select con.conname into c_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'student_private_details'
    and con.contype = 'u'
    and pg_get_constraintdef(con.oid) ilike '%college_id%enrollment_number%';

  if c_name is not null then
    execute format('alter table public.student_private_details drop constraint if exists %I', c_name);
  end if;
end
$$;

create unique index if not exists uq_private_college_enrollment_nonempty
  on public.student_private_details (college_id, enrollment_number)
  where enrollment_number is not null and length(trim(enrollment_number)) > 0;

-- Hardened protect_profile_privileged_columns() — preserves ALL security locks,
-- Admin vs Super Admin hierarchy, NO pg_trigger_depth() bypass, search_path = ''.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  jwt_role text := coalesce(pg_catalog.current_setting('request.jwt.claim.role', true), '');
  claims_role text := '';
  actor_role text;
begin
  begin
    claims_role := coalesce(
      (nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
      ''
    );
  exception when others then
    claims_role := '';
  end;

  -- Trusted backend roles only (no pg_trigger_depth() bypass)
  if current_user in ('service_role', 'postgres', 'supabase_admin')
     or jwt_role = 'service_role'
     or claims_role = 'service_role' then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.created_at is distinct from old.created_at then
    raise exception 'Immutable profile identifier or timestamp cannot be altered.';
  end if;

  if new.email_verified is distinct from old.email_verified then
    raise exception 'Email verification status can only be changed by trusted auth verification.';
  end if;

  if new.is_verified is distinct from old.is_verified
     or new.verified_method is distinct from old.verified_method
     or new.verified_at is distinct from old.verified_at then
    raise exception 'Verification status can only be set through approved server verification review.';
  end if;

  -- Silently preserve server-maintained social counters for non-privileged roles
  new.followers_count := old.followers_count;
  new.following_count := old.following_count;

  actor_role := public.current_user_role();

  if coalesce(actor_role, 'student') not in ('admin', 'super_admin') then
    if new.role is distinct from old.role then
      raise exception 'Role modification is restricted to Super Admin.';
    end if;
    if new.is_suspended is distinct from old.is_suspended
       or new.suspension_reason is distinct from old.suspension_reason
       or new.suspended_until is distinct from old.suspended_until
       or new.suspended_at is distinct from old.suspended_at
       or new.suspended_by is distinct from old.suspended_by then
      raise exception 'Suspension flags can only be changed by administrators.';
    end if;
    if new.admin_username is distinct from old.admin_username then
      raise exception 'Admin usernames are restricted to Super Admin.';
    end if;
    if new.college_id is distinct from old.college_id
       or new.branch_id is distinct from old.branch_id
       or new.semester_id is distinct from old.semester_id
       or new.academic_year is distinct from old.academic_year then
      raise exception 'Students cannot alter verified college, branch, semester, or academic year directly.';
    end if;
    return new;
  end if;

  -- Enforce Super Admin vs ordinary Admin hierarchy
  if actor_role = 'admin' then
    if new.role is distinct from old.role then
      raise exception 'Only Super Admin may assign or modify administrator roles.';
    end if;
    if new.admin_username is distinct from old.admin_username then
      raise exception 'Only Super Admin may assign administrator login usernames.';
    end if;
    if old.role = 'super_admin' and (
      new.is_suspended is distinct from old.is_suspended
      or new.suspension_reason is distinct from old.suspension_reason
      or new.suspended_until is distinct from old.suspended_until
      or new.college_id is distinct from old.college_id
      or new.branch_id is distinct from old.branch_id
    ) then
      raise exception 'Ordinary administrators cannot modify Super Admin accounts.';
    end if;
    if old.role = 'admin' and auth.uid() is distinct from old.id and (
      new.is_suspended is distinct from old.is_suspended
      or new.suspension_reason is distinct from old.suspension_reason
      or new.suspended_until is distinct from old.suspended_until
    ) then
      raise exception 'Only Super Admin may suspend or restore another administrator.';
    end if;
  end if;

  if old.role = 'super_admin' and new.is_suspended = true then
    raise exception 'Super Admin account cannot be suspended directly.';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_privileged_columns() from public, anon, authenticated;
grant execute on function public.protect_profile_privileged_columns() to service_role;

drop trigger if exists trg_protect_profile_privileged_columns on public.profiles;
create trigger trg_protect_profile_privileged_columns
before update on public.profiles
for each row execute function public.protect_profile_privileged_columns();

-- Student Follows (created BEFORE indexes, trigger, grants, and policies)
create table if not exists public.student_follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (follower_id <> following_id),
  unique (follower_id, following_id)
);

create index if not exists idx_student_follows_follower on public.student_follows (follower_id);
create index if not exists idx_student_follows_following on public.student_follows (following_id);

create or replace function public.sync_student_follow_counts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    update public.profiles set followers_count = followers_count + 1 where id = new.following_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.profiles set following_count = greatest(0, following_count - 1) where id = old.follower_id;
    update public.profiles set followers_count = greatest(0, followers_count - 1) where id = old.following_id;
    return old;
  end if;
  return null;
end;
$$;

revoke all on function public.sync_student_follow_counts() from public, anon, authenticated;
grant execute on function public.sync_student_follow_counts() to service_role;

drop trigger if exists trg_student_follows_sync on public.student_follows;
create trigger trg_student_follows_sync
after insert or delete on public.student_follows
for each row execute function public.sync_student_follow_counts();

-- Student Achievements & Certificates
create table if not exists public.student_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_type text not null check (entry_type in ('achievement', 'certificate')),
  title text not null check (char_length(trim(title)) between 2 and 140),
  issuer text not null default '' check (char_length(issuer) <= 120),
  issue_date date,
  credential_url text,
  description text not null default '' check (char_length(description) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_student_credentials_user
  on public.student_credentials (user_id, created_at desc);

-- Optional Student Verification Requests (documents strictly private!)
create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  college_id uuid not null references public.colleges(id) on delete cascade,
  method text not null check (method in ('institutional_email', 'document')),
  institutional_email text,
  document_path text,
  document_name text,
  document_mime_type text,
  notes text not null default '' check (char_length(notes) <= 800),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_verification_pending_per_user
  on public.verification_requests (user_id)
  where status = 'pending';

create index if not exists idx_verification_requests_status
  on public.verification_requests (status, created_at desc);

drop trigger if exists trg_verification_requests_updated_at on public.verification_requests;
create trigger trg_verification_requests_updated_at
before update on public.verification_requests
for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Community Feeds Extensions (My College Feed + India Feed + Media + Replies)
-- ----------------------------------------------------------------------------

alter table public.discussions
  add column if not exists feed_scope text not null default 'college',
  add column if not exists post_category text not null default 'general',
  add column if not exists media_paths text[] not null default '{}',
  add column if not exists video_path text,
  add column if not exists project_url text,
  add column if not exists github_url text,
  add column if not exists hashtags text[] not null default '{}',
  add column if not exists college_tags text[] not null default '{}',
  add column if not exists tech_tags text[] not null default '{}',
  add column if not exists likes_count integer not null default 0,
  add column if not exists bookmarks_count integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'discussions'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%feed_scope%'
  ) then
    alter table public.discussions
      add constraint chk_discussions_feed_scope check (feed_scope in ('college', 'india'));
  end if;
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'discussions'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%post_category%'
  ) then
    alter table public.discussions
      add constraint chk_discussions_post_category check (post_category in ('general', 'project', 'achievement', 'event'));
  end if;
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'discussions'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%likes_count%'
  ) then
    alter table public.discussions
      add constraint chk_discussions_likes_nonneg check (likes_count >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public' and rel.relname = 'discussions'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%bookmarks_count%'
  ) then
    alter table public.discussions
      add constraint chk_discussions_bookmarks_nonneg check (bookmarks_count >= 0);
  end if;
end
$$;

create index if not exists idx_discussions_feed_scope_created
  on public.discussions (feed_scope, is_hidden, is_pinned desc, created_at desc);

alter table public.comments
  add column if not exists parent_comment_id uuid references public.comments(id) on delete cascade;

create index if not exists idx_comments_parent_comment
  on public.comments (parent_comment_id)
  where parent_comment_id is not null;

create table if not exists public.discussion_likes (
  id uuid primary key default gen_random_uuid(),
  discussion_id uuid not null references public.discussions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (discussion_id, user_id)
);

create table if not exists public.discussion_bookmarks (
  id uuid primary key default gen_random_uuid(),
  discussion_id uuid not null references public.discussions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (discussion_id, user_id)
);

create or replace function public.sync_discussion_likes_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.discussions set likes_count = likes_count + 1 where id = new.discussion_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.discussions set likes_count = greatest(0, likes_count - 1) where id = old.discussion_id;
    return old;
  end if;
  return null;
end;
$$;

revoke all on function public.sync_discussion_likes_count() from public, anon, authenticated;
grant execute on function public.sync_discussion_likes_count() to service_role;

drop trigger if exists trg_discussion_likes_sync on public.discussion_likes;
create trigger trg_discussion_likes_sync
after insert or delete on public.discussion_likes
for each row execute function public.sync_discussion_likes_count();

create or replace function public.sync_discussion_bookmarks_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.discussions set bookmarks_count = bookmarks_count + 1 where id = new.discussion_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.discussions set bookmarks_count = greatest(0, bookmarks_count - 1) where id = old.discussion_id;
    return old;
  end if;
  return null;
end;
$$;

revoke all on function public.sync_discussion_bookmarks_count() from public, anon, authenticated;
grant execute on function public.sync_discussion_bookmarks_count() to service_role;

drop trigger if exists trg_discussion_bookmarks_sync on public.discussion_bookmarks;
create trigger trg_discussion_bookmarks_sync
after insert or delete on public.discussion_bookmarks
for each row execute function public.sync_discussion_bookmarks_count();

-- Update discussions RLS to support My College Feed + India Feed safely
drop policy if exists "Discussions scoped by branch" on public.discussions;
create policy "Discussions scoped by branch" on public.discussions
for select to authenticated
using (
  public.is_staff_role()
  or (
    is_hidden = false
    and (
      feed_scope = 'india'
      or (
        college_id = public.current_user_college_id()
        and (is_cross_branch = true or branch_id = public.current_user_branch_id())
      )
    )
  )
);

-- ----------------------------------------------------------------------------
-- 4. Events, Opportunities & Notification Preferences
-- ----------------------------------------------------------------------------

create table if not exists public.campus_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 4 and 160),
  slug text not null unique,
  event_type text not null
    check (event_type in ('hackathon', 'workshop', 'fest', 'competition', 'seminar', 'tech_event')),
  description text not null check (char_length(trim(description)) >= 20),
  organizer_name text not null check (char_length(trim(organizer_name)) >= 2),
  college_id uuid references public.colleges(id) on delete set null,
  state_name text not null,
  city_name text not null,
  mode text not null default 'in_person' check (mode in ('in_person', 'online', 'hybrid')),
  venue text not null default '',
  registration_url text,
  start_date date not null,
  end_date date,
  deadline date,
  tags text[] not null default '{}',
  submitted_by uuid references public.profiles(id) on delete set null,
  moderation_status text not null default 'pending_review'
    check (moderation_status in ('pending_review', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  moderation_notes text,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_campus_events_status_date
  on public.campus_events (moderation_status, start_date asc);

drop trigger if exists trg_campus_events_updated_at on public.campus_events;
create trigger trg_campus_events_updated_at
before update on public.campus_events
for each row execute function public.handle_updated_at();

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 4 and 160),
  slug text not null unique,
  opportunity_type text not null
    check (opportunity_type in ('internship', 'student_programme', 'competition', 'workshop', 'career')),
  organization_name text not null check (char_length(trim(organization_name)) >= 2),
  description text not null check (char_length(trim(description)) >= 20),
  college_id uuid references public.colleges(id) on delete set null,
  state_name text not null default 'All India',
  city_name text not null default 'Remote',
  work_mode text not null default 'remote' check (work_mode in ('remote', 'onsite', 'hybrid')),
  stipend_or_reward text not null default '',
  apply_url text,
  deadline date,
  eligibility text not null default 'B.Tech / B.E. / Diploma / M.Tech',
  tags text[] not null default '{}',
  submitted_by uuid references public.profiles(id) on delete set null,
  moderation_status text not null default 'pending_review'
    check (moderation_status in ('pending_review', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  moderation_notes text,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_opportunities_status_deadline
  on public.opportunities (moderation_status, deadline asc nulls last, created_at desc);

drop trigger if exists trg_opportunities_updated_at on public.opportunities;
create trigger trg_opportunities_updated_at
before update on public.opportunities
for each row execute function public.handle_updated_at();

alter table public.user_preferences
  add column if not exists notify_follows boolean not null default true,
  add column if not exists notify_engagement boolean not null default true,
  add column if not exists notify_teams boolean not null default true,
  add column if not exists notify_college boolean not null default true,
  add column if not exists notify_events boolean not null default true;

-- ----------------------------------------------------------------------------
-- 5. Least-Privilege Table Grants & Strict RLS Policies
-- ----------------------------------------------------------------------------

alter table public.indian_states enable row level security;
alter table public.indian_cities enable row level security;
alter table public.college_departments enable row level security;
alter table public.college_requests enable row level security;
alter table public.college_representatives enable row level security;
alter table public.student_follows enable row level security;
alter table public.student_credentials enable row level security;
alter table public.verification_requests enable row level security;
alter table public.discussion_likes enable row level security;
alter table public.discussion_bookmarks enable row level security;
alter table public.campus_events enable row level security;
alter table public.opportunities enable row level security;

revoke all on
  public.indian_states,
  public.indian_cities,
  public.college_departments,
  public.college_requests,
  public.college_representatives,
  public.student_follows,
  public.student_credentials,
  public.verification_requests,
  public.discussion_likes,
  public.discussion_bookmarks,
  public.campus_events,
  public.opportunities
from anon, authenticated;

grant select on public.indian_states, public.indian_cities, public.college_departments, public.college_representatives, public.campus_events, public.opportunities to anon;
grant select on public.indian_states, public.indian_cities, public.college_departments, public.college_representatives to authenticated;
grant select, insert on public.college_requests to authenticated;
grant select, insert, delete on public.student_follows, public.discussion_likes, public.discussion_bookmarks to authenticated;
grant select, insert, update, delete on public.student_credentials to authenticated;
grant select, insert on public.verification_requests to authenticated;
grant select, insert on public.campus_events, public.opportunities to authenticated;

grant select, insert, update, delete on
  public.indian_states,
  public.indian_cities,
  public.college_departments,
  public.college_requests,
  public.college_representatives,
  public.student_follows,
  public.student_credentials,
  public.verification_requests,
  public.discussion_likes,
  public.discussion_bookmarks,
  public.campus_events,
  public.opportunities
to service_role;

-- Geo states & cities (public reference data)
drop policy if exists "Geo states readable" on public.indian_states;
create policy "Geo states readable" on public.indian_states
for select using (true);

drop policy if exists "Geo cities readable" on public.indian_cities;
create policy "Geo cities readable" on public.indian_cities
for select using (true);

-- College departments (split anon vs authenticated so anon never evaluates is_admin_role())
drop policy if exists "College departments readable" on public.college_departments;
drop policy if exists "College departments readable by anon" on public.college_departments;
create policy "College departments readable by anon" on public.college_departments
for select to anon using (is_active = true);
create policy "College departments readable" on public.college_departments
for select to authenticated using (is_active = true or public.is_admin_role());

-- College requests (submit own or guest; read own or admin)
drop policy if exists "Users create or view own college requests" on public.college_requests;
create policy "Users create or view own college requests" on public.college_requests
for select to authenticated using (requested_by = auth.uid() or public.is_admin_role());

drop policy if exists "Users submit college requests" on public.college_requests;
create policy "Users submit college requests" on public.college_requests
for insert to authenticated with check (
  (requested_by is null or requested_by = auth.uid())
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
  and created_college_id is null
);

-- Official College Representatives (split anon vs authenticated)
drop policy if exists "College reps public" on public.college_representatives;
drop policy if exists "College reps readable by anon" on public.college_representatives;
create policy "College reps readable by anon" on public.college_representatives
for select to anon using (is_active = true);
create policy "College reps public" on public.college_representatives
for select to authenticated using (is_active = true or public.is_admin_role());

-- Student follows (authenticated read only — prevents anonymous scraping)
drop policy if exists "Follows readable authenticated" on public.student_follows;
create policy "Follows readable authenticated" on public.student_follows
for select to authenticated using (auth.uid() is not null);

drop policy if exists "Users follow/unfollow self" on public.student_follows;
create policy "Users follow/unfollow self" on public.student_follows
for insert to authenticated with check (follower_id = auth.uid());

drop policy if exists "Users unfollow self" on public.student_follows;
create policy "Users unfollow self" on public.student_follows
for delete to authenticated using (follower_id = auth.uid());

-- Student credentials (hide suspended users' entries; owner manages own)
drop policy if exists "Student credentials readable" on public.student_credentials;
create policy "Student credentials readable" on public.student_credentials
for select to authenticated using (
  user_id = auth.uid()
  or public.is_admin_role()
  or exists (
    select 1 from public.profiles p
    where p.id = student_credentials.user_id and p.is_suspended = false
  )
);

drop policy if exists "Users manage own credentials" on public.student_credentials;
drop policy if exists "Users insert own credentials" on public.student_credentials;
drop policy if exists "Users update own credentials" on public.student_credentials;
drop policy if exists "Users delete own credentials" on public.student_credentials;
create policy "Users insert own credentials" on public.student_credentials
for insert to authenticated with check (user_id = auth.uid() or public.is_admin_role());
create policy "Users update own credentials" on public.student_credentials
for update to authenticated
using (user_id = auth.uid() or public.is_admin_role())
with check (user_id = auth.uid() or public.is_admin_role());
create policy "Users delete own credentials" on public.student_credentials
for delete to authenticated using (user_id = auth.uid() or public.is_admin_role());

-- Private verification docs/requests strictly isolated to owner + admin
drop policy if exists "Owner or admin views verification request" on public.verification_requests;
create policy "Owner or admin views verification request" on public.verification_requests
for select to authenticated using (user_id = auth.uid() or public.is_admin_role());

drop policy if exists "Owner creates verification request" on public.verification_requests;
create policy "Owner creates verification request" on public.verification_requests
for insert to authenticated with check (
  user_id = auth.uid()
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
);

-- Discussion likes & bookmarks (explicit per-action policies)
drop policy if exists "Discussion likes user owned" on public.discussion_likes;
drop policy if exists "Discussion likes select own" on public.discussion_likes;
drop policy if exists "Discussion likes insert own" on public.discussion_likes;
drop policy if exists "Discussion likes delete own" on public.discussion_likes;
create policy "Discussion likes select own" on public.discussion_likes
for select to authenticated using (user_id = auth.uid() or public.is_admin_role());
create policy "Discussion likes insert own" on public.discussion_likes
for insert to authenticated with check (user_id = auth.uid());
create policy "Discussion likes delete own" on public.discussion_likes
for delete to authenticated using (user_id = auth.uid() or public.is_admin_role());

drop policy if exists "Discussion bookmarks user owned" on public.discussion_bookmarks;
drop policy if exists "Discussion bookmarks select own" on public.discussion_bookmarks;
drop policy if exists "Discussion bookmarks insert own" on public.discussion_bookmarks;
drop policy if exists "Discussion bookmarks delete own" on public.discussion_bookmarks;
create policy "Discussion bookmarks select own" on public.discussion_bookmarks
for select to authenticated using (user_id = auth.uid() or public.is_admin_role());
create policy "Discussion bookmarks insert own" on public.discussion_bookmarks
for insert to authenticated with check (user_id = auth.uid());
create policy "Discussion bookmarks delete own" on public.discussion_bookmarks
for delete to authenticated using (user_id = auth.uid() or public.is_admin_role());

-- Campus Events (split anon vs authenticated; moderation status enforced)
drop policy if exists "Approved events readable; unapproved restricted" on public.campus_events;
drop policy if exists "Approved events readable by anon" on public.campus_events;
create policy "Approved events readable by anon" on public.campus_events
for select to anon using (moderation_status = 'approved');
create policy "Approved events readable; unapproved restricted" on public.campus_events
for select to authenticated using (moderation_status = 'approved' or submitted_by = auth.uid() or public.is_staff_role());

drop policy if exists "Authenticated submit events" on public.campus_events;
create policy "Authenticated submit events" on public.campus_events
for insert to authenticated with check (submitted_by = auth.uid() and moderation_status = 'pending_review');

-- Opportunities (split anon vs authenticated; moderation status enforced)
drop policy if exists "Approved opportunities readable; unapproved restricted" on public.opportunities;
drop policy if exists "Approved opportunities readable by anon" on public.opportunities;
create policy "Approved opportunities readable by anon" on public.opportunities
for select to anon using (moderation_status = 'approved');
create policy "Approved opportunities readable; unapproved restricted" on public.opportunities
for select to authenticated using (moderation_status = 'approved' or submitted_by = auth.uid() or public.is_staff_role());

drop policy if exists "Authenticated submit opportunities" on public.opportunities;
create policy "Authenticated submit opportunities" on public.opportunities
for insert to authenticated with check (submitted_by = auth.uid() and moderation_status = 'pending_review');

commit;

notify pgrst, 'reload schema';
