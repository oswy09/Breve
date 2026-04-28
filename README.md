# Polla Breve

Base de proyecto en Nuxt 3 (Vue 3) con:

- Supabase (Auth + PostgreSQL)
- Pinia para estado global
- Tailwind CSS
- Nitro preset para Vercel

## Stack

- Framework: Nuxt 3 + Vue 3
- Estado global: Pinia
- Backend/DB: Supabase
- Deploy objetivo: Vercel

## Requisitos

- Node.js 20+
- Proyecto creado en Supabase

## Variables de entorno

Copia `.env.example` a `.env` y completa:

- `NUXT_PUBLIC_SUPABASE_URL`
- `NUXT_PUBLIC_SUPABASE_ANON_KEY`
- `NUXT_API_FOOTBALL_KEY` (API-Football)
- `NUXT_SPORTMONKS_API_TOKEN` (Sportmonks)

Opcionales:

- `NUXT_API_FOOTBALL_SEASON` (default: `2025`)
- `NUXT_PUBLIC_API_FOOTBALL_SEASON` (default: `2025`)
- `NUXT_PUBLIC_SPORTMONKS_WIDGET_BASE` (default: `https://widgets.sportmonks.com/football/fixtures`)

## Scripts

- `npm run dev`: servidor de desarrollo Nuxt
- `npm run build`: build de produccion
- `npm run preview`: preview local del build
- `npm run typecheck`: chequeo de tipos para Nuxt/Vue

## Auth Google (Supabase)

1. En Supabase, habilita proveedor Google en Authentication > Providers.
2. Configura Redirect URL:
   - `http://localhost:3000/auth/callback`
3. En Vercel, agrega tambien la URL final de produccion con `/auth/callback`.

## Base de datos (Fase 1)

Ejecuta el script en `supabase/schema.sql` desde el SQL Editor de Supabase.

## Avatares y perfil

- El perfil permite editar `username` y subir avatar.
- El avatar se guarda en Storage, bucket `avatars`, ruta por usuario: `<user_id>/avatar.<ext>`.
- Las politicas y configuracion del bucket ya vienen incluidas en `supabase/schema.sql`.
- Si ya habias corrido el schema antes, vuelve a ejecutar el archivo para crear bucket/politicas nuevas.

## Seeds Champions 2026

Orden recomendado en Supabase SQL Editor:

1. `supabase/schema.sql`
2. `supabase/seed_champions_2026.sql`
3. `supabase/seed_predicciones_champions_2026.sql`

Notas:

- El seed de predicciones usa hasta 3 usuarios existentes de `public.perfiles`.
- Si solo tienes 1 o 2 perfiles, inserta para esos disponibles sin fallar.

