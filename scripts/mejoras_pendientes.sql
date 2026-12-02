-- ============================================================================
-- MORDISCO - RPCs PARA CLICS EN CONTACTO Y ACTIVACIÓN CON CUPÓN 100%
-- ============================================================================

create or replace function public.registrar_clic_anuncio(
  p_anuncio_id uuid,
  p_tipo text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_tipo not in ('whatsapp', 'telegram') then
    return jsonb_build_object('ok', false, 'error', 'invalid_type');
  end if;

  if p_tipo = 'whatsapp' then
    update public.anuncios
    set total_clics_whatsapp = coalesce(total_clics_whatsapp, 0) + 1
    where id = p_anuncio_id
      and activo = true;
  else
    update public.anuncios
    set total_clics_telegram = coalesce(total_clics_telegram, 0) + 1
    where id = p_anuncio_id
      and activo = true;
  end if;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.registrar_clic_anuncio(uuid, text) from public;
grant execute on function public.registrar_clic_anuncio(uuid, text) to anon, authenticated;

create or replace function public.activar_anuncio_con_cupon(
  p_anuncio_id uuid,
  p_plan_id uuid,
  p_cupon_codigo text default null,
  p_metodo text default 'yape'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_anuncio record;
  v_plan record;
  v_cupon record;
  v_descuento numeric := 0;
  v_total numeric := 0;
  v_vigente timestamptz := null;
  v_metodo text := case when p_metodo in ('yape', 'plin') then p_metodo else 'yape' end;
  v_pago_id uuid;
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

  select * into v_plan
  from public.planes
  where id = p_plan_id
    and activo = true;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'plan_not_found');
  end if;

  if coalesce(trim(p_cupon_codigo), '') <> '' then
    select * into v_cupon
    from public.cupones
    where upper(codigo) = upper(trim(p_cupon_codigo))
      and activo = true
    for update;

    if not found then
      return jsonb_build_object('ok', false, 'error', 'cupon_invalido');
    end if;

    if v_cupon.fecha_expiracion is not null and v_cupon.fecha_expiracion < now() then
      return jsonb_build_object('ok', false, 'error', 'cupon_expirado');
    end if;

    if v_cupon.usos_maximos is not null and coalesce(v_cupon.usos_actuales, 0) >= v_cupon.usos_maximos then
      return jsonb_build_object('ok', false, 'error', 'cupon_agotado');
    end if;

    if coalesce(v_cupon.monto_fijo_descuento, 0) > 0 then
      v_descuento := least(coalesce(v_plan.precio, 0), v_cupon.monto_fijo_descuento);
    elsif coalesce(v_cupon.porcentaje_descuento, 0) > 0 then
      v_descuento := (coalesce(v_plan.precio, 0) * v_cupon.porcentaje_descuento) / 100.0;
    else
      return jsonb_build_object('ok', false, 'error', 'cupon_invalido');
    end if;
  end if;

  v_total := greatest(0, coalesce(v_plan.precio, 0) - v_descuento);

  if v_total > 0 then
    return jsonb_build_object('ok', false, 'error', 'requiere_pago');
  end if;

  if v_cupon.id is not null then
    update public.cupones
    set usos_actuales = coalesce(usos_actuales, 0) + 1
    where id = v_cupon.id;
  end if;

  if coalesce(v_plan.dias_duracion, 0) > 0 then
    v_vigente := date_trunc(
      'day',
      greatest(now(), coalesce(v_anuncio.vigente_hasta, now())) + make_interval(days => v_plan.dias_duracion)
    ) + interval '23 hours 59 minutes 59 seconds';
  end if;

  insert into public.pagos (
    anuncio_id,
    plan_id,
    cupon_id,
    metodo,
    monto_esperado,
    comprobante_url,
    estado,
    fecha_aprobacion,
    aprobado_por,
    token_usado,
    origen_aprobacion
  )
  values (
    v_anuncio.id,
    v_plan.id,
    v_cupon.id,
    v_metodo,
    0,
    'cupon-100',
    'aprobado',
    now(),
    v_uid,
    true,
    'cupon_100'
  )
  returning id into v_pago_id;

  update public.anuncios
  set activo = true,
      es_vip = coalesce(v_plan.es_destacado, false),
      plan_id = v_plan.id,
      vigente_hasta = v_vigente,
      ultima_republicacion = now(),
      updated_at = now()
  where id = v_anuncio.id;

  return jsonb_build_object(
    'ok', true,
    'pago_id', v_pago_id,
    'vigente_hasta', v_vigente
  );
end;
$$;

revoke all on function public.activar_anuncio_con_cupon(uuid, uuid, text, text) from public;
grant execute on function public.activar_anuncio_con_cupon(uuid, uuid, text, text) to authenticated;
