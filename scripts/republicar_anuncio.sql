-- Republicación visible en el inicio
-- Ejecutar en el SQL Editor de Supabase.
--
-- Cambios:
-- 1. Los anuncios del plan Gratuito también pueden republicarse.
-- 2. Republicar solo reactiva y vuelve a subir el anuncio al inicio.
-- 3. No extiende vigente_hasta; para extender el periodo se usa Renovar.
-- 4. El botón se habilita según configuracion_admin.dias_espera_republicar.

update public.anuncios
set ultima_republicacion = created_at
where ultima_republicacion is null;

create or replace function public.republicar_anuncio(p_anuncio_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_anuncio record;
  v_plan record;
  v_dias integer;
  v_base timestamptz;
  v_fecha_habil timestamptz;
  v_es_gratis boolean;
begin
  if v_uid is null or (not public.es_ofertante() and not public.es_admin()) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  select * into v_anuncio
  from public.anuncios
  where id = p_anuncio_id
  for update;

  if not found or (v_anuncio.usuario_id <> v_uid and not public.es_admin()) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  if not public.es_admin()
     and v_anuncio.vigente_hasta is not null
     and v_anuncio.vigente_hasta < now() then
    return jsonb_build_object('ok', false, 'error', 'vencido');
  end if;

  select * into v_plan
  from public.planes
  where id = v_anuncio.plan_id and activo = true;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'plan_not_found');
  end if;

  v_es_gratis := coalesce(v_plan.precio, 0) <= 0;

  if not v_es_gratis and not public.es_admin() then
    if not exists (
      select 1
      from public.pagos
      where anuncio_id = p_anuncio_id
        and estado = 'aprobado'
    ) then
      return jsonb_build_object('ok', false, 'error', 'sin_pago_aprobado');
    end if;
  end if;

  select coalesce(dias_espera_republicar, 0) into v_dias
  from public.configuracion_admin
  where id = 1;

  v_base := coalesce(v_anuncio.ultima_republicacion, v_anuncio.created_at, now());
  v_fecha_habil := v_base + make_interval(days => coalesce(v_dias, 0));

  if not public.es_admin() and now() < v_fecha_habil then
    return jsonb_build_object(
      'ok', false,
      'error', 'en_espera',
      'dias_restantes', ceil(extract(epoch from (v_fecha_habil - now())) / 86400.0)::int,
      'fecha_habil', v_fecha_habil
    );
  end if;

  update public.anuncios
  set activo = true,
      ultima_republicacion = now(),
      updated_at = now()
  where id = p_anuncio_id;

  return jsonb_build_object(
    'ok', true,
    'dias_espera', coalesce(v_dias, 0)
  );
end;
$$;

revoke all on function public.republicar_anuncio(uuid) from public;
grant execute on function public.republicar_anuncio(uuid) to authenticated;
