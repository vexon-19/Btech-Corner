-- 0025_safe_global_user_deletion.sql
-- Enables safe permanent account deletion with documented retention policy:
-- 1. Platform announcements remain intact (created_by becomes NULL on delete instead of blocking with RESTRICT).
-- 2. Approved shared educational resources remain intact and anonymized (uploader_id becomes NULL instead of cascading).
--    Unapproved/rejected uploads are deleted explicitly by the server deletion workflow along with their Storage objects.
-- 3. trg_sync_badges_from_resource guards NULL uploader_id defensively.

ALTER TABLE public.announcements
  ALTER COLUMN created_by DROP NOT NULL;

ALTER TABLE public.announcements
  DROP CONSTRAINT IF EXISTS announcements_created_by_fkey;

ALTER TABLE public.announcements
  ADD CONSTRAINT announcements_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.resources
  ALTER COLUMN uploader_id DROP NOT NULL;

ALTER TABLE public.resources
  DROP CONSTRAINT IF EXISTS resources_uploader_id_fkey;

ALTER TABLE public.resources
  ADD CONSTRAINT resources_uploader_id_fkey
  FOREIGN KEY (uploader_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.trg_sync_badges_from_resource()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'DELETE' then
    if old.uploader_id is not null then
      perform public.sync_contributor_badges(old.uploader_id);
    end if;
    return old;
  end if;
  if new.uploader_id is not null then
    perform public.sync_contributor_badges(new.uploader_id);
  end if;
  return new;
end;
$function$;
