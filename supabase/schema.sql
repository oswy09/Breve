-- Phase 1 schema for Polla Breve

create table if not exists public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  avatar_url text,
  puntos_globales integer not null default 0
);

create table if not exists public.partidos (
  id bigserial primary key,
  equipo_local text not null,
  equipo_visitante text not null,
  fecha timestamptz not null,
  goles_local smallint,
  goles_visitante smallint,
  estado_partido text not null
    check (estado_partido in ('programado', 'en_juego', 'finalizado'))
);

create table if not exists public.predicciones (
  id bigserial primary key,
  user_id uuid not null references public.perfiles (id) on delete cascade,
  partido_id bigint not null references public.partidos (id) on delete cascade,
  goles_local_pred smallint not null check (goles_local_pred >= 0),
  goles_visitante_pred smallint not null check (goles_visitante_pred >= 0),
  puntos_ganados integer not null default 0,
  unique (user_id, partido_id)
);

create index if not exists idx_partidos_fecha on public.partidos (fecha);
create index if not exists idx_predicciones_user_id on public.predicciones (user_id);
create index if not exists idx_predicciones_partido_id on public.predicciones (partido_id);

alter table public.perfiles enable row level security;
alter table public.partidos enable row level security;
alter table public.predicciones enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public' and tablename = 'perfiles' and policyname = 'perfiles_select_all'
  ) then
    create policy perfiles_select_all on public.perfiles
      for select
      using (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public' and tablename = 'perfiles' and policyname = 'perfiles_insert_own'
  ) then
    create policy perfiles_insert_own on public.perfiles
      for insert
      with check (auth.uid() = id);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public' and tablename = 'perfiles' and policyname = 'perfiles_update_own'
  ) then
    create policy perfiles_update_own on public.perfiles
      for update
      using (auth.uid() = id)
      with check (auth.uid() = id);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public' and tablename = 'partidos' and policyname = 'partidos_select_all'
  ) then
    create policy partidos_select_all on public.partidos
      for select
      using (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public' and tablename = 'predicciones' and policyname = 'predicciones_select_own'
  ) then
    create policy predicciones_select_own on public.predicciones
      for select
      using (auth.uid() = user_id);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public' and tablename = 'predicciones' and policyname = 'predicciones_select_all_authenticated'
  ) then
    create policy predicciones_select_all_authenticated on public.predicciones
      for select
      to authenticated
      using (true);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public' and tablename = 'predicciones' and policyname = 'predicciones_insert_own'
  ) then
    create policy predicciones_insert_own on public.predicciones
      for insert
      with check (auth.uid() = user_id);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public' and tablename = 'predicciones' and policyname = 'predicciones_update_own'
  ) then
    create policy predicciones_update_own on public.predicciones
      for update
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  3145728,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_public_read'
  ) then
    create policy avatars_public_read on storage.objects
      for select
      using (bucket_id = 'avatars');
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_insert_own_folder'
  ) then
    create policy avatars_insert_own_folder on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'avatars'
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_update_own_folder'
  ) then
    create policy avatars_update_own_folder on storage.objects
      for update
      to authenticated
      using (
        bucket_id = 'avatars'
        and owner = auth.uid()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
      with check (
        bucket_id = 'avatars'
        and owner = auth.uid()
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'avatars_delete_own_folder'
  ) then
    create policy avatars_delete_own_folder on storage.objects
      for delete
      to authenticated
      using (
        bucket_id = 'avatars'
        and owner = auth.uid()
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;
end
$$;
