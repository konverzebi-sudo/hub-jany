-- =====================================================================
-- 25 · NOTAS DE CANVA EDITABLES (solo la ponente)
-- Permite que la ponente cambie el texto de sus notas desde la guía.
-- Solo se puede cambiar el texto de notas_canva de talleres donde es ponente.
-- Se puede correr más de una vez.
-- =====================================================================
drop policy if exists p_notascanva_upd on public.notas_canva;
create policy p_notascanva_upd on public.notas_canva
  for update using (public.es_ponente(taller_id)) with check (public.es_ponente(taller_id));
