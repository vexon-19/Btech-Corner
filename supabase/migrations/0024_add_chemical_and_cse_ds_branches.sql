-- 0024_add_chemical_and_cse_ds_branches.sql
-- Adds Chemical Engineering (CHE) and CSE (Data Science) (CSE-DS) branches
-- idempotently across all existing colleges without modifying existing branch IDs.

INSERT INTO public.branches (
  college_id,
  code,
  name,
  short_name,
  total_semesters,
  is_active,
  display_order
)
SELECT
  c.id,
  v.code,
  v.name,
  v.short_name,
  8,
  true,
  v.display_order
FROM public.colleges c
CROSS JOIN (
  VALUES
    ('CSE-DS', 'CSE (Data Science)', 'CSE DS', 9),
    ('CHE', 'Chemical Engineering', 'CHE', 10)
) AS v(code, name, short_name, display_order)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.branches b
  WHERE b.college_id = c.id
    AND (
      upper(btrim(b.code)) = v.code
      OR lower(btrim(b.name)) = lower(v.name)
    )
)
ON CONFLICT DO NOTHING;
