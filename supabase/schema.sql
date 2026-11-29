-- IEEE PES UNCP — esquema inicial del portal privado.
-- Ejecutar completo en Supabase > SQL Editor como propietario del proyecto.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null default 'member' check (role in ('member', 'admin')),
  public_name_consent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists public_name_consent_at timestamptz;
alter table public.profiles add column if not exists email_confirmed_at timestamptz;

create or replace function public.is_pes_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

create or replace function public.handle_new_pes_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, public_name_consent_at)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    case
      when lower(new.email) = 'ieeepesuncp2025@gmail.com' then 'admin'
      else 'member'
    end,
    case when new.raw_user_meta_data->>'public_name_consent' = 'true' then now() else null end
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_pes_user_created on auth.users;
create trigger on_pes_user_created
after insert on auth.users
for each row execute procedure public.handle_new_pes_user();

-- Crear perfiles para usuarios de Auth que ya existían antes de instalar el trigger.
-- El correo institucional del capítulo se marca como administrador inicial.
insert into public.profiles (id, email, full_name, role)
select
  u.id,
  lower(u.email),
  coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1)),
  case
    when lower(u.email) = 'ieeepesuncp2025@gmail.com' then 'admin'
    else 'member'
  end
from auth.users u
where u.email is not null
on conflict (id) do update
set email = excluded.email;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  event_date date,
  registration_url text,
  flyer_url text,
  is_published boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.webinars (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{6,15}$'),
  description text not null default '',
  is_published boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete restrict,
  recipient_email text not null,
  full_name text not null,
  title text not null,
  event_name text not null,
  certificate_type text not null default 'participation' check (certificate_type in ('participation','speaker','organizer','board_member','volunteer','special_recognition')),
  issued_at date not null default current_date,
  verification_code text not null unique default ('PES-' || upper(encode(extensions.gen_random_bytes(16), 'hex'))),
  storage_path text not null unique,
  status text not null default 'valid' check (status in ('valid', 'revoked')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Compatibilidad con proyectos existentes.
alter table public.certificates add column if not exists certificate_type text not null default 'participation';
alter table public.certificates add column if not exists recipient_email text;

-- Los certificados ya emitidos conservan el correo de su titular actual.
update public.certificates c
set recipient_email = p.email
from public.profiles p
where c.owner_id = p.id
  and (c.recipient_email is null or btrim(c.recipient_email) = '');

alter table public.certificates alter column owner_id drop not null;
alter table public.certificates alter column recipient_email set not null;

-- Vincular certificados pendientes solo cuando el correo de la cuenta esté confirmado.
create or replace function public.attach_pending_pes_certificates()
returns trigger
language plpgsql
security definer
set search_path = public
as $
begin
  if new.email is not null and new.email_confirmed_at is not null then
    update public.certificates
    set owner_id = new.id
    where owner_id is null
      and lower(btrim(recipient_email)) = lower(btrim(new.email));
  end if;
  return new;
end;
$;

create or replace function public.sync_pes_profile_email_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public
as $
begin
  update public.profiles
  set email_confirmed_at = new.email_confirmed_at
  where id = new.id;
  return new;
end;
$;

drop trigger if exists zz_attach_pending_pes_certificates_insert on auth.users;
create trigger zz_attach_pending_pes_certificates_insert
after insert on auth.users
for each row execute procedure public.attach_pending_pes_certificates();

drop trigger if exists zz_attach_pending_pes_certificates_confirm on auth.users;
drop trigger if exists zzz_sync_pes_profile_email_confirmation on auth.users;
drop trigger if exists zzz_sync_pes_profile_email_confirmation_insert on auth.users;
create trigger zzz_sync_pes_profile_email_confirmation_insert
after insert on auth.users
for each row execute procedure public.sync_pes_profile_email_confirmation();

drop trigger if exists zzz_sync_pes_profile_email_confirmation on auth.users;
create trigger zzz_sync_pes_profile_email_confirmation
after update of email_confirmed_at on auth.users
for each row execute procedure public.sync_pes_profile_email_confirmation();
create trigger zz_attach_pending_pes_certificates_confirm
after update of email_confirmed_at on auth.users
for each row execute procedure public.attach_pending_pes_certificates();

create index if not exists certificates_pending_email_idx
  on public.certificates (lower(btrim(recipient_email)))
  where owner_id is null;
create index if not exists certificates_owner_id_idx on public.certificates(owner_id);
create index if not exists certificates_code_idx on public.certificates(verification_code);

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.webinars enable row level security;
alter table public.certificates enable row level security;

drop policy if exists "profile owner or admin can read" on public.profiles;
create policy "profile owner or admin can read" on public.profiles
for select to authenticated using (id = auth.uid() or public.is_pes_admin());
-- No policy for members to update role/full_name/email. Admin changes are performed in the dashboard.

drop policy if exists "published events or admin" on public.events;
create policy "published events or admin" on public.events
for select to anon, authenticated using (is_published = true or public.is_pes_admin());
drop policy if exists "admin manages events" on public.events;
create policy "admin manages events" on public.events
for all to authenticated using (public.is_pes_admin()) with check (public.is_pes_admin());

drop policy if exists "published webinars or admin" on public.webinars;
create policy "published webinars or admin" on public.webinars
for select to anon, authenticated using (is_published = true or public.is_pes_admin());
drop policy if exists "admin manages webinars" on public.webinars;
create policy "admin manages webinars" on public.webinars
for all to authenticated using (public.is_pes_admin()) with check (public.is_pes_admin());

drop policy if exists "owner or admin reads certificates" on public.certificates;
create policy "owner or admin reads certificates" on public.certificates
for select to authenticated using (owner_id = auth.uid() or public.is_pes_admin());
drop policy if exists "admin manages certificates" on public.certificates;
create policy "admin manages certificates" on public.certificates
for all to authenticated using (public.is_pes_admin()) with check (public.is_pes_admin());

-- Función pública de verificación: devuelve solo datos autorizados, nunca la ruta del PDF.
drop function if exists public.verify_certificate(text);
create function public.verify_certificate(p_code text)
returns table (
  full_name text,
  title text,
  event_name text,
  certificate_type text,
  issued_at date,
  status text,
  verification_code text
)
language sql
stable
security definer
set search_path = public
as $$
  select c.full_name, c.title, c.event_name, c.certificate_type, c.issued_at, c.status, c.verification_code
  from public.certificates c
  where c.verification_code = upper(trim(p_code))
  limit 1;
$$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- Almacenamiento: flyers públicos; PDF certificados siempre privado.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media-public', 'media-public', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 8388608, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('certificados', 'certificados', false, 12582912, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 12582912, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public reads public media" on storage.objects;
create policy "public reads public media" on storage.objects
for select to anon, authenticated using (bucket_id = 'media-public');
drop policy if exists "admin uploads public media" on storage.objects;
create policy "admin uploads public media" on storage.objects
for insert to authenticated with check (bucket_id = 'media-public' and public.is_pes_admin());
drop policy if exists "admin updates public media" on storage.objects;
create policy "admin updates public media" on storage.objects
for update to authenticated using (bucket_id = 'media-public' and public.is_pes_admin()) with check (bucket_id = 'media-public' and public.is_pes_admin());
drop policy if exists "admin deletes public media" on storage.objects;
create policy "admin deletes public media" on storage.objects
for delete to authenticated using (bucket_id = 'media-public' and public.is_pes_admin());

drop policy if exists "certificate owner or admin downloads private pdf" on storage.objects;
create policy "certificate owner or admin downloads private pdf" on storage.objects
for select to authenticated using (
  bucket_id = 'certificados'
  and (
    public.is_pes_admin()
    or exists (
      select 1
      from public.certificates c
      where c.storage_path = storage.objects.name
        and c.owner_id = auth.uid()
    )
  )
);
drop policy if exists "admin uploads private pdf" on storage.objects;
create policy "admin uploads private pdf" on storage.objects
for insert to authenticated with check (bucket_id = 'certificados' and public.is_pes_admin());
drop policy if exists "admin updates private pdf" on storage.objects;
create policy "admin updates private pdf" on storage.objects
for update to authenticated using (bucket_id = 'certificados' and public.is_pes_admin()) with check (bucket_id = 'certificados' and public.is_pes_admin());
drop policy if exists "admin deletes private pdf" on storage.objects;
create policy "admin deletes private pdf" on storage.objects
for delete to authenticated using (bucket_id = 'certificados' and public.is_pes_admin());

-- Permisos SQL básicos; las políticas RLS anteriores siguen limitando cada fila.
grant select on public.events, public.webinars to anon, authenticated;
grant insert, update, delete on public.events, public.webinars to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.certificates to authenticated;

-- Administrador inicial de IEEE PES UNCP.
-- El correo institucional indicado arriba recibe rol admin automáticamente
-- cuando se registra, gracias al trigger handle_new_pes_user().
-- Si esa cuenta YA existía antes de ejecutar este esquema, el bloque siguiente
-- también la promueve a administradora (si el perfil ya fue creado).
update public.profiles
set role = 'admin'
where lower(email) = lower('ieeepesuncp2025@gmail.com');

-- Si el usuario todavía no existe, no pasa nada: cuando se registre después
-- con ieeepesuncp2025@gmail.com, el trigger le asignará el rol admin.
