-- IEEE PES UNCP: emitir certificados antes del registro y vincularlos al confirmar el correo.
-- Ejecutar en Supabase > SQL Editor. Es idempotente.

alter table public.certificates
  add column if not exists recipient_email text;

alter table public.profiles
  add column if not exists email_confirmed_at timestamptz;

update public.profiles p
set email_confirmed_at = u.email_confirmed_at
from auth.users u
where p.id = u.id
  and p.email_confirmed_at is distinct from u.email_confirmed_at;

-- Recuperar el correo de los certificados ya emitidos.
update public.certificates c
set recipient_email = p.email
from public.profiles p
where c.owner_id = p.id
  and (c.recipient_email is null or btrim(c.recipient_email) = '');

-- En el esquema actual todos los certificados existentes tienen owner_id y profile.
-- Si esta validación falla, no se fuerza NOT NULL: revisar los registros antes de continuar.
do $$
begin
  if exists (select 1 from public.certificates where recipient_email is null or btrim(recipient_email) = '') then
    raise exception 'Hay certificados sin recipient_email. Revisa sus perfiles antes de continuar.';
  end if;
end
$$;

alter table public.certificates alter column owner_id drop not null;
alter table public.certificates alter column recipient_email set not null;

create index if not exists certificates_pending_email_idx
  on public.certificates (lower(btrim(recipient_email)))
  where owner_id is null;

-- Esta función solo vincula registros cuyo correo ya fue confirmado por Supabase Auth.
create or replace function public.attach_pending_pes_certificates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is not null and new.email_confirmed_at is not null then
    update public.certificates
    set owner_id = new.id
    where owner_id is null
      and lower(btrim(recipient_email)) = lower(btrim(new.email));
  end if;
  return new;
end;
$$;

drop trigger if exists zz_attach_pending_pes_certificates_insert on auth.users;
create trigger zz_attach_pending_pes_certificates_insert
after insert on auth.users
for each row execute procedure public.attach_pending_pes_certificates();

drop trigger if exists zz_attach_pending_pes_certificates_confirm on auth.users;

create or replace function public.sync_pes_profile_email_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set email_confirmed_at = new.email_confirmed_at
  where id = new.id;
  return new;
end;
$$;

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

-- Los PDF pendientes usan una carpeta neutral; el acceso se concede por owner_id,
-- no por el nombre de la carpeta. Los PDF históricos también siguen siendo accesibles.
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
