-- ============================================================================
-- MORDISCO - COLUMNAS PENDIENTES DE PAGOS Y PERFILES
-- Ejecutar una vez en el SQL Editor de Supabase.
--
-- Corrige:
--   * pagos.origen_aprobacion  (usada por las RPC de aprobación/cupones)
--   * perfiles.telefono_pendiente (usada por el flujo OTP de cambio de celular)
--
-- La aplicación ya funciona sin estas columnas, pero aplicarlas mantiene
-- compatibilidad con las funciones SQL existentes y con otras integraciones.
-- ============================================================================

alter table public.pagos
  add column if not exists origen_aprobacion text;

comment on column public.pagos.origen_aprobacion is
  'Origen de la aprobación: panel_admin, whatsapp_magic_link, cupon_100, automatico.';

alter table public.perfiles
  add column if not exists telefono_pendiente text;

comment on column public.perfiles.telefono_pendiente is
  'Celular nuevo pendiente de confirmación por OTP. Se limpia al verificar.';

-- Refrescar el esquema expuesto por PostgREST para que tome las columnas nuevas.
notify pgrst, 'reload schema';

-- ----------------------------------------------------------------------------
-- Corregir el RPC de visitas: anuncios.titulo es varchar(150) y la función
-- declaraba text, lo que provoca "structure of query does not match function
-- result type" al listar visitas.
-- ----------------------------------------------------------------------------
create or replace function public.listar_visitas_ofertante(p_limite integer default 50)
returns table (
  id uuid,
  anuncio_id uuid,
  anuncio_titulo text,
  visitante_id uuid,
  visitante_nombre text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'no_session';
  end if;

  return query
  select
    v.id,
    v.anuncio_id,
    a.titulo::text,
    v.visitante_id,
    coalesce(p.nombre_comercial, 'Invitado')::text as visitante_nombre,
    v.created_at
  from public.anuncio_visitas v
  join public.anuncios a on a.id = v.anuncio_id
  left join public.perfiles p on p.id = v.visitante_id
  where a.usuario_id = (select auth.uid()) or public.es_admin()
  order by v.created_at desc
  limit least(greatest(coalesce(p_limite, 50), 1), 500);
end;
$$;

revoke all on function public.listar_visitas_ofertante(integer) from public;
grant execute on function public.listar_visitas_ofertante(integer) to authenticated;

