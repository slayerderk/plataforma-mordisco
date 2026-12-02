-- ============================================================================
-- MORDISCO - OTP OBLIGATORIO Y CAMBIO DE CELULAR SEGURO
-- Ejecutar en Supabase SQL Editor después de scripts/security_p0.sql.
--
-- Cambios:
-- 1. El celular nuevo queda en "telefono_pendiente" hasta verificar el OTP.
-- 2. El celular público (perfiles.telefono) NO se sobrescribe antes de verificar.
-- 3. Al verificar se promueve el pendiente y se marca telefono_verificado = true.
-- ============================================================================

alter table public.perfiles
  add column if not exists telefono_pendiente text;

-- Evita dos perfiles con el mismo celular. Si ya hay duplicados, limpia antes.
create unique index if not exists perfiles_telefono_unique
  on public.perfiles (telefono)
  where telefono is not null and telefono <> '';

-- ----------------------------------------------------------------------------
-- Solicitar OTP: guarda el número como pendiente, no como número público.
-- ----------------------------------------------------------------------------
create or replace function public.solicitar_otp_perfil(
  p_telefono text,
  p_nombre text,
  p_codigo_hash text,
  p_expira timestamptz,
  p_server_secret text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ultimo_envio timestamptz;
  v_telefono text := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'no_session');
  end if;

  if not exists (
    select 1
    from public.configuracion_privada
    where id = 1
      and otp_server_secret = p_server_secret
  ) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if length(v_telefono) < 9 or length(v_telefono) > 11 then
    return jsonb_build_object('ok', false, 'error', 'invalid_phone');
  end if;

  if exists (
    select 1
    from public.perfiles
    where id <> v_uid
      and regexp_replace(coalesce(telefono, ''), '\D', '', 'g') = v_telefono
  ) then
    return jsonb_build_object('ok', false, 'error', 'telefono_en_uso');
  end if;

  select otp_ultimo_envio
  into v_ultimo_envio
  from public.perfiles
  where id = v_uid;

  if v_ultimo_envio is not null and v_ultimo_envio > now() - interval '60 seconds' then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  insert into public.perfiles (
    id,
    nombre_comercial,
    telefono,
    telefono_verificado,
    telefono_pendiente,
    codigo_otp,
    otp_expira,
    otp_intentos,
    otp_ultimo_envio
  )
  values (
    v_uid,
    coalesce(nullif(trim(p_nombre), ''), 'Ofertante Mordisco'),
    v_telefono,
    false,
    v_telefono,
    p_codigo_hash,
    p_expira,
    0,
    now()
  )
  on conflict (id) do update
  set nombre_comercial = coalesce(nullif(trim(p_nombre), ''), public.perfiles.nombre_comercial),
      telefono = case
        when public.perfiles.telefono is null or public.perfiles.telefono = ''
          then v_telefono
        else public.perfiles.telefono
      end,
      telefono_pendiente = v_telefono,
      codigo_otp = excluded.codigo_otp,
      otp_expira = excluded.otp_expira,
      otp_intentos = 0,
      otp_ultimo_envio = now();

  return jsonb_build_object('ok', true, 'telefono_pendiente', v_telefono);
end;
$$;

revoke all on function public.solicitar_otp_perfil(text, text, text, timestamptz, text) from public;
grant execute on function public.solicitar_otp_perfil(text, text, text, timestamptz, text) to authenticated;

-- ----------------------------------------------------------------------------
-- Verificar OTP: promueve el número pendiente y marca verificado.
-- Devuelve el teléfono para que el servidor sincronice auth.users.phone.
-- ----------------------------------------------------------------------------
create or replace function public.verificar_otp_perfil(p_codigo_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_perfil record;
  v_telefono text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'no_session');
  end if;

  select codigo_otp, otp_expira, otp_intentos, telefono_verificado, telefono, telefono_pendiente
  into v_perfil
  from public.perfiles
  where id = v_uid
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  -- Si ya está verificado y no hay un número nuevo pendiente, no hay nada que hacer.
  if v_perfil.telefono_verificado
     and (v_perfil.telefono_pendiente is null or v_perfil.telefono_pendiente = '') then
    return jsonb_build_object('ok', true, 'telefono', v_perfil.telefono);
  end if;

  if v_perfil.otp_intentos >= 5 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;

  if v_perfil.otp_expira is null or v_perfil.otp_expira < now() then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  if v_perfil.codigo_otp is null or v_perfil.codigo_otp <> p_codigo_hash then
    update public.perfiles
    set otp_intentos = otp_intentos + 1
    where id = v_uid;

    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  v_telefono := regexp_replace(
    coalesce(nullif(v_perfil.telefono_pendiente, ''), v_perfil.telefono),
    '\D',
    '',
    'g'
  );

  if exists (
    select 1
    from public.perfiles
    where id <> v_uid
      and regexp_replace(coalesce(telefono, ''), '\D', '', 'g') = v_telefono
  ) then
    return jsonb_build_object('ok', false, 'error', 'telefono_en_uso');
  end if;

  update public.perfiles
  set telefono = v_telefono,
      telefono_verificado = true,
      telefono_pendiente = null,
      codigo_otp = null,
      otp_expira = null,
      otp_intentos = 0
  where id = v_uid;

  return jsonb_build_object('ok', true, 'telefono', v_telefono);
end;
$$;

revoke all on function public.verificar_otp_perfil(text) from public;
grant execute on function public.verificar_otp_perfil(text) to authenticated;
