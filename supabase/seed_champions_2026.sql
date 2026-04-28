-- Seed data for Champions 2026 semifinals + final
-- Run after schema.sql

begin;

delete from public.predicciones
where partido_id in (
  select id
  from public.partidos
  where equipo_local in ('Real Madrid', 'PSG', 'Bayern', 'Borussia Dortmund', 'Ganador SF1')
    and equipo_visitante in ('Bayern', 'Borussia Dortmund', 'Real Madrid', 'PSG', 'Ganador SF2')
);

delete from public.partidos
where equipo_local in ('Real Madrid', 'PSG', 'Bayern', 'Borussia Dortmund', 'Ganador SF1')
  and equipo_visitante in ('Bayern', 'Borussia Dortmund', 'Real Madrid', 'PSG', 'Ganador SF2');

insert into public.partidos (
  equipo_local,
  equipo_visitante,
  fecha,
  goles_local,
  goles_visitante,
  estado_partido
)
values
  ('Real Madrid', 'Bayern', '2026-04-28T19:00:00.000Z', null, null, 'programado'),
  ('PSG', 'Borussia Dortmund', '2026-04-29T19:00:00.000Z', null, null, 'programado'),
  ('Bayern', 'Real Madrid', '2026-05-05T19:00:00.000Z', null, null, 'programado'),
  ('Borussia Dortmund', 'PSG', '2026-05-06T19:00:00.000Z', null, null, 'programado'),
  ('Ganador SF1', 'Ganador SF2', '2026-05-31T19:00:00.000Z', null, null, 'programado');

commit;
