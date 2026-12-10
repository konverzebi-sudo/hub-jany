-- Quita la nota de prueba de audio de la diapositiva 2 (taller primer-agente).
-- Pegar en Supabase > SQL Editor y ejecutar una vez.
update public.notas_canva nc
set notas = null, actualizado_en = now()
from public.talleres t
where t.id = nc.taller_id
  and t.slug = 'primer-agente'
  and nc.page_id = 'PBRQ9KJltSBTlY5h'
  and nc.notas like 'Prueba de audio%';
