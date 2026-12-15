-- =====================================================================
-- 24 · DINÁMICA 3 EN LA MASTER CLASS: LOS 25 CONCEPTOS (modo 'bloques')
-- Jany lo pidió el 2026-12-02: que la Master Class tenga todos los conceptos
-- en el ejercicio, igual que el taller de prueba (primer-agente).
-- Copia "modo" y "conceptos" de la dinámica "marketing" de primer-agente
-- a la de master-class-ia-agente. Conserva sus 4 bloques ("categorias") si
-- ya los tiene. No borra respuestas ni toques. Se puede correr más de una vez.
-- Al final muestra cómo quedó (modo y cuántos conceptos).
-- =====================================================================
update public.actividades d
set config = d.config
  || jsonb_build_object('modo', 'bloques', 'conceptos', o.config->'conceptos')
  || case when d.config ? 'categorias' then '{}'::jsonb else jsonb_build_object('categorias', o.config->'categorias') end
from public.actividades o, public.talleres t_origen, public.talleres t_destino
where t_origen.id = o.taller_id and t_origen.slug = 'primer-agente' and o.clave = 'marketing'
  and t_destino.id = d.taller_id and t_destino.slug = 'master-class-ia-agente' and d.clave = 'marketing'
  and jsonb_typeof(o.config->'conceptos') = 'array'
returning d.config->>'modo' as modo,
          jsonb_array_length(d.config->'conceptos') as conceptos,
          jsonb_array_length(coalesce(d.config->'categorias', '[]'::jsonb)) as bloques;
