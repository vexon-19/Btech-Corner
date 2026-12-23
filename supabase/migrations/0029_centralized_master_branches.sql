-- 0029_centralized_master_branches.sql
-- Creates a centralized academic branch master catalog (`public.master_branches`)
-- and links every existing college-specific branch mapping row in `public.branches`
-- via `master_branch_id`, preserving ALL 970 existing UUIDs and ALL 8 incoming FKs.
--
-- Backward compatibility & safety:
-- - Does NOT delete any existing `public.branches` rows.
-- - Does NOT alter `profiles`, `resources`, `subjects`, `discussions`,
--   `announcements`, `campus_events`, `college_representatives`, or `teams` FKs.
-- - Enforces uniqueness on `master_branches` (case-insensitive code & name)
--   and on `public.branches (college_id, master_branch_id)`.
-- - Uses strict RLS + `(select public.is_admin_role())` initplan pattern.

-- 1. Create centralized master branches catalog
CREATE TABLE IF NOT EXISTS public.master_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (char_length(btrim(code)) BETWEEN 2 AND 24),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 140),
  short_name text NOT NULL CHECK (char_length(btrim(short_name)) BETWEEN 2 AND 48),
  default_semesters smallint NOT NULL DEFAULT 8 CHECK (default_semesters BETWEEN 1 AND 12),
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Prevent duplicate master branches (case- and whitespace-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS idx_master_branches_code_ci
  ON public.master_branches (upper(btrim(code)));

CREATE UNIQUE INDEX IF NOT EXISTS idx_master_branches_name_ci
  ON public.master_branches (lower(btrim(name)));

CREATE INDEX IF NOT EXISTS idx_master_branches_active_order
  ON public.master_branches (is_active, display_order, name);

-- Updated-at trigger (reuses existing handle_updated_at())
DROP TRIGGER IF EXISTS trg_master_branches_updated_at ON public.master_branches;
CREATE TRIGGER trg_master_branches_updated_at
  BEFORE UPDATE ON public.master_branches
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Enable RLS and apply least-privilege grants
ALTER TABLE public.master_branches ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.master_branches FROM anon, authenticated;
GRANT SELECT ON TABLE public.master_branches TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.master_branches TO service_role;

DROP POLICY IF EXISTS "Active master branches readable by anon" ON public.master_branches;
CREATE POLICY "Active master branches readable by anon"
  ON public.master_branches
  FOR SELECT
  TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS "Active master branches readable" ON public.master_branches;
CREATE POLICY "Active master branches readable"
  ON public.master_branches
  FOR SELECT
  TO authenticated
  USING (is_active = true OR (select public.is_admin_role()));

-- 2. Seed canonical engineering branches idempotently (no mock data; exact 10 existing branches)
INSERT INTO public.master_branches (code, name, short_name, default_semesters, is_active, display_order)
SELECT v.code, v.name, v.short_name, v.default_semesters, true, v.display_order
FROM (
  VALUES
    ('CSE',      'Computer Science & Engineering',                    'CSE',         8::smallint,  1),
    ('CSE-AIML', 'CSE – Artificial Intelligence & Machine Learning',  'CSE AI & ML', 8::smallint,  2),
    ('CSE-DS',   'CSE – Data Science',                                'CSE DS',      8::smallint,  3),
    ('CSE-CYB',  'CSE – Cybersecurity',                               'CSE Cyber',   8::smallint,  4),
    ('IT',       'Information Technology',                            'IT',          8::smallint,  5),
    ('ECE',      'Electronics & Communication Engineering',           'ECE',         8::smallint,  6),
    ('EE',       'Electrical Engineering',                            'EE',          8::smallint,  7),
    ('ME',       'Mechanical Engineering',                            'ME',          8::smallint,  8),
    ('CE',       'Civil Engineering',                                 'CE',          8::smallint,  9),
    ('CHE',      'Chemical Engineering',                              'CHE',         8::smallint, 10)
) AS v(code, name, short_name, default_semesters, display_order)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.master_branches mb
  WHERE upper(btrim(mb.code)) = upper(btrim(v.code))
     OR lower(btrim(mb.name)) = lower(btrim(v.name))
);

-- 3. Link `public.branches` (college-branch availability table) to `public.master_branches`
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS master_branch_id uuid REFERENCES public.master_branches(id) ON DELETE RESTRICT;

-- Backfill existing rows deterministically (preserving all UUIDs and handling EC -> ECE alias)
UPDATE public.branches b
SET master_branch_id = mb.id
FROM public.master_branches mb
WHERE b.master_branch_id IS NULL
  AND (
    (upper(btrim(b.code)) = 'EC' AND mb.code = 'ECE')
    OR upper(btrim(b.code)) = upper(btrim(mb.code))
  );

-- Secondary name-based safety backfill for any custom-coded legacy rows
UPDATE public.branches b
SET master_branch_id = mb.id
FROM public.master_branches mb
WHERE b.master_branch_id IS NULL
  AND lower(btrim(b.name)) = lower(btrim(mb.name));

-- Refuse to proceed if any unmapped legacy branch row exists (never invent/delete silently)
DO $$
DECLARE
  v_unmapped integer;
BEGIN
  SELECT count(*) INTO v_unmapped
  FROM public.branches
  WHERE master_branch_id IS NULL;

  IF v_unmapped > 0 THEN
    RAISE EXCEPTION 'Cannot finalize master_branch_id migration: % unmapped rows remain in public.branches', v_unmapped;
  END IF;
END $$;

ALTER TABLE public.branches
  ALTER COLUMN master_branch_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_branches_master_branch_id
  ON public.branches (master_branch_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_branches_college_master_unique
  ON public.branches (college_id, master_branch_id);
