-- IEEE PES UNCP: tipos de certificados y consulta pública de verificación.
-- Ejecutar una sola vez en Supabase > SQL Editor. Es seguro volver a ejecutarlo.

alter table public.certificates
  add column if not exists certificate_type text not null default 'participation';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'certificates_certificate_type_check'
      and conrelid = 'public.certificates'::regclass
  ) then
    alter table public.certificates
      add constraint certificates_certificate_type_check
      check (certificate_type in (
        'participation',
        'speaker',
        'organizer',
        'board_member',
        'volunteer',
        'special_recognition'
      ));
  end if;
end
$$;

-- Se recrea porque PostgreSQL no permite cambiar directamente el tipo de retorno de esta función.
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
  select
    c.full_name,
    c.title,
    c.event_name,
    c.certificate_type,
    c.issued_at,
    c.status,
    c.verification_code
  from public.certificates c
  where c.verification_code = upper(trim(p_code))
  limit 1;
$$;

revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;
