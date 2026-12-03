-- EduVault private file storage schema
-- Run this once in the Supabase SQL Editor for this project.

create table if not exists public.vault_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 255),
  storage_path text not null unique,
  size bigint not null check (size >= 0 and size <= 52428800),
  mime_type text not null default 'application/octet-stream',
  created_at timestamptz not null default now()
);

alter table public.vault_files enable row level security;

drop policy if exists "Users can read their vault files" on public.vault_files;
create policy "Users can read their vault files" on public.vault_files
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can add their vault files" on public.vault_files;
create policy "Users can add their vault files" on public.vault_files
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can delete their vault files" on public.vault_files;
create policy "Users can delete their vault files" on public.vault_files
  for delete to authenticated using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit)
values ('edu-vault-files', 'edu-vault-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "Users can read objects in their vault folder" on storage.objects;
create policy "Users can read objects in their vault folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'edu-vault-files' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users can upload objects to their vault folder" on storage.objects;
create policy "Users can upload objects to their vault folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'edu-vault-files' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users can delete objects in their vault folder" on storage.objects;
create policy "Users can delete objects in their vault folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'edu-vault-files' and (storage.foldername(name))[1] = auth.uid()::text);
