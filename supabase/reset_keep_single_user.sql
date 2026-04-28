-- Mantiene un solo usuario por correo y elimina el resto.
-- Ejecutar en Supabase Dashboard > SQL Editor.
-- 1) Reemplaza el correo en keep_email.
-- 2) Ejecuta el script completo.

do $$
declare
  keep_email text := 'TU_CORREO_AQUI@gmail.com';
  keep_user_id uuid;
begin
  select id
  into keep_user_id
  from auth.users
  where lower(email) = lower(keep_email)
  limit 1;

  if keep_user_id is null then
    raise exception 'No se encontro el usuario a conservar con correo: %', keep_email;
  end if;

  -- Borra todos los demas usuarios de autenticacion.
  -- Por FK con ON DELETE CASCADE, tambien se borran filas relacionadas en public.perfiles.
  delete from auth.users
  where aud = 'authenticated'
    and id <> keep_user_id;

  -- Limpieza defensiva por si existe algun perfil huerfano.
  delete from public.perfiles
  where id <> keep_user_id;
end
$$;
