-- IEEE PES UNCP: contenido editable desde el panel de administración.
-- Ejecutar una sola vez en Supabase > SQL Editor. Es seguro volver a ejecutarlo.

create table if not exists public.site_content (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in (
    'news','courses','projects','team','gallery','videos','partners','achievements','resources'
  )),
  content jsonb not null default '{}'::jsonb,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists site_content_section_public_order_idx
  on public.site_content (section, is_published, sort_order, created_at);

alter table public.site_content enable row level security;

drop policy if exists "public reads published site content" on public.site_content;
create policy "public reads published site content" on public.site_content
for select to anon, authenticated
using (is_published = true or public.is_pes_admin());

drop policy if exists "admins manage site content" on public.site_content;
create policy "admins manage site content" on public.site_content
for all to authenticated
using (public.is_pes_admin())
with check (public.is_pes_admin());

grant select on public.site_content to anon, authenticated;
grant insert, update, delete on public.site_content to authenticated;
