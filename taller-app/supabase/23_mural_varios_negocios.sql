-- =====================================================================
-- 23 · DINÁMICA 1 (¿A qué te dedicas?): CADA NEGOCIO POR SEPARADO EN EL MURAL
-- Cada participante puede mandar varios negocios (datos.textos = lista,
-- datos.usuarios = el @ de cada uno). Antes el mural del alumno recibía
-- todos juntos en un solo texto ("Uno · Otro"). Ahora la función devuelve
-- un renglón por negocio, con su número (n) y su propio @.
-- No toca tablas ni respuestas guardadas. Se puede correr más de una vez.
-- Correr en Supabase → SQL Editor (proyecto hub-enexpansion).
-- =====================================================================
drop function if exists public.respuestas_mural(uuid);
create function public.respuestas_mural(a uuid)
returns table(id uuid, n int, nombre text, usuario text, texto text, actualizado_en timestamptz)
language sql stable security definer set search_path = public as $$
  select re.id,
         t.n::int,
         nullif(split_part(coalesce(p.nombre, ''), ' ', 1), ''),
         case when jsonb_typeof(re.datos->'usuarios') = 'array'
              then nullif(re.datos->'usuarios'->>((t.n - 1)::int), '')
              else nullif(re.datos->>'usuario', '') end,
         t.texto, re.actualizado_en
  from public.respuestas re
  join public.actividades ac on ac.id = re.actividad_id
  left join public.perfiles p on p.id = re.user_id
  cross join lateral (
    select x.texto, x.n
    from jsonb_array_elements_text(case when jsonb_typeof(re.datos->'textos') = 'array' then re.datos->'textos' else '[]'::jsonb end)
         with ordinality as x(texto, n)
    union all
    select re.datos->>'texto', 1::bigint where jsonb_typeof(re.datos->'textos') is distinct from 'array'
  ) t
  where re.actividad_id = a
    and public.es_miembro(ac.taller_id)
    and coalesce((ac.config->>'mural')::boolean, false)
    and coalesce(t.texto, '') <> ''
  order by re.actualizado_en asc, t.n asc
  limit 400
$$;
grant execute on function public.respuestas_mural(uuid) to authenticated;
