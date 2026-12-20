-- ============================================================================
-- BTech Corner — Profile Avatars Storage Bucket & Strict Owner-Only Policies
-- Safe, idempotent setup for student profile photos.
-- - Public READ allowed for displaying crisp avatars across navbar/profiles
-- - WRITE / UPDATE / DELETE strictly restricted to authenticated file owner
--   under folder `<auth.uid()>/...` (never publicly writable).
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  true,
  3145728,
  array[
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
on conflict (id) do update
set public = true,
    file_size_limit = 3145728,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

-- Ensure RLS is active on storage.objects and recreate policies idempotently
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Avatar images publicly readable'
  ) then
    create policy "Avatar images publicly readable"
    on storage.objects for select
    using (bucket_id = 'profile-avatars');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users upload own avatar image'
  ) then
    create policy "Users upload own avatar image"
    on storage.objects for insert
    to authenticated
    with check (
      bucket_id = 'profile-avatars'
      and (storage.foldername(name))[1] = auth.uid()::text
    );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users update own avatar image'
  ) then
    create policy "Users update own avatar image"
    on storage.objects for update
    to authenticated
    using (
      bucket_id = 'profile-avatars'
      and (storage.foldername(name))[1] = auth.uid()::text
    )
    with check (
      bucket_id = 'profile-avatars'
      and (storage.foldername(name))[1] = auth.uid()::text
    );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users delete own avatar image'
  ) then
    create policy "Users delete own avatar image"
    on storage.objects for delete
    to authenticated
    using (
      bucket_id = 'profile-avatars'
      and (storage.foldername(name))[1] = auth.uid()::text
    );
  end if;
end
$$;
