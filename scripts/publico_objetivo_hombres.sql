-- ============================================================================
-- Público objetivo: "hombres" como valor por defecto
-- Ejecutar en Supabase → SQL Editor.
--
-- Cambia el valor por defecto para los registros nuevos. Los registros que ya
-- existen conservan su valor; si quieres reclasificarlos, usa el bloque
-- opcional del final.
-- ============================================================================

alter table public.perfiles
  alter column publico_objetivo set default 'hombres';

alter table public.anuncios
  alter column publico_objetivo set default 'hombres';

-- ----------------------------------------------------------------------------
-- Opcional: pasar a "hombres" los registros existentes que quedaron con el
-- valor por defecto anterior. Descomenta si todo tu catálogo es para hombres.
-- ----------------------------------------------------------------------------
-- update public.perfiles
-- set publico_objetivo = 'hombres'
-- where publico_objetivo = 'mujeres';
--
-- update public.anuncios
-- set publico_objetivo = 'hombres'
-- where publico_objetivo = 'mujeres';
