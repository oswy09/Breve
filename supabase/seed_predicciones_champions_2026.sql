-- Seed predictions for Champions 2026 semifinals + final
-- Requires:
-- 1) partidos loaded (run seed_champions_2026.sql first)
-- 2) at least 1-3 rows in public.perfiles

begin;

with demo_users as (
  select
    id,
    row_number() over (order by id) as user_slot
  from public.perfiles
  order by id
  limit 3
),
target_matches as (
  select
    id,
    case
      when equipo_local = 'Real Madrid' and equipo_visitante = 'Bayern' then 'sf1_ida'
      when equipo_local = 'PSG' and equipo_visitante = 'Borussia Dortmund' then 'sf2_ida'
      when equipo_local = 'Bayern' and equipo_visitante = 'Real Madrid' then 'sf1_vuelta'
      when equipo_local = 'Borussia Dortmund' and equipo_visitante = 'PSG' then 'sf2_vuelta'
      when equipo_local = 'Ganador SF1' and equipo_visitante = 'Ganador SF2' then 'final'
      else null
    end as match_key
  from public.partidos
  where (equipo_local, equipo_visitante) in (
    ('Real Madrid', 'Bayern'),
    ('PSG', 'Borussia Dortmund'),
    ('Bayern', 'Real Madrid'),
    ('Borussia Dortmund', 'PSG'),
    ('Ganador SF1', 'Ganador SF2')
  )
),
prediction_template as (
  select *
  from (values
    -- user_slot 1
    (1, 'sf1_ida', 2, 1, 0),
    (1, 'sf2_ida', 1, 1, 0),
    (1, 'sf1_vuelta', 1, 2, 0),
    (1, 'sf2_vuelta', 1, 0, 0),
    (1, 'final', 2, 0, 0),
    -- user_slot 2
    (2, 'sf1_ida', 1, 1, 0),
    (2, 'sf2_ida', 0, 1, 0),
    (2, 'sf1_vuelta', 2, 1, 0),
    (2, 'sf2_vuelta', 1, 2, 0),
    (2, 'final', 1, 2, 0),
    -- user_slot 3
    (3, 'sf1_ida', 0, 2, 0),
    (3, 'sf2_ida', 2, 0, 0),
    (3, 'sf1_vuelta', 1, 1, 0),
    (3, 'sf2_vuelta', 2, 2, 0),
    (3, 'final', 0, 0, 0)
  ) as t(user_slot, match_key, goles_local_pred, goles_visitante_pred, puntos_ganados)
)
insert into public.predicciones (
  user_id,
  partido_id,
  goles_local_pred,
  goles_visitante_pred,
  puntos_ganados
)
select
  u.id,
  m.id,
  p.goles_local_pred,
  p.goles_visitante_pred,
  p.puntos_ganados
from prediction_template p
join demo_users u
  on u.user_slot = p.user_slot
join target_matches m
  on m.match_key = p.match_key
where m.match_key is not null
on conflict (user_id, partido_id)
do update set
  goles_local_pred = excluded.goles_local_pred,
  goles_visitante_pred = excluded.goles_visitante_pred,
  puntos_ganados = excluded.puntos_ganados;

commit;
