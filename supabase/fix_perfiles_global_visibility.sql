-- Arregla el problema donde cada usuario solo ve su propio perfil.
-- Ejecutar en Supabase Dashboard > SQL Editor.

begin;

alter table if exists public.perfiles enable row level security;

-- Limpia politicas previas para evitar conflictos.
drop policy if exists perfiles_select_all on public.perfiles;
drop policy if exists perfiles_select_own on public.perfiles;
drop policy if exists perfiles_insert_own on public.perfiles;
drop policy if exists perfiles_update_own on public.perfiles;

-- Todos los usuarios (anon/autenticados) pueden leer la tabla.
create policy perfiles_select_all
on public.perfiles
for select
using (true);

-- Cada usuario solo inserta/actualiza su propio registro.
create policy perfiles_insert_own
on public.perfiles
for insert
to authenticated
with check (auth.uid() = id);

create policy perfiles_update_own
on public.perfiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- Permisos de tabla (si faltan en el proyecto remoto).
grant usage on schema public to anon, authenticated;
grant select on public.perfiles to anon, authenticated;
grant insert, update on public.perfiles to authenticated;

-- Crea perfiles faltantes para usuarios que ya existen en auth.users.
insert into public.perfiles (id, username, avatar_url, puntos_globales)
select
  u.id,
  (
    coalesce(
      nullif(regexp_replace(lower(coalesce(u.raw_user_meta_data->>'preferred_username', '')), '[^a-z0-9_]', '_', 'g'), ''),
      nullif(regexp_replace(lower(coalesce(u.raw_user_meta_data->>'full_name', '')), '[^a-z0-9_]', '_', 'g'), ''),
      nullif(regexp_replace(lower(split_part(coalesce(u.email, ''), '@', 1)), '[^a-z0-9_]', '_', 'g'), ''),
      'user'
    )
  )::text
  || '_' || substring(u.id::text, 1, 6),
  nullif(u.raw_user_meta_data->>'avatar_url', ''),
  0
from auth.users u
where u.aud = 'authenticated'
  and not exists (
    select 1
    from public.perfiles p
    where p.id = u.id
  );

commit;
