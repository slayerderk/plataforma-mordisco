-- ============================================================================
-- Planes: límite de anuncios por plan + público objetivo (hombres / mujeres)
-- Ejecutar en Supabase → SQL Editor. Es idempotente (se puede correr 2 veces).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Público objetivo en perfiles y anuncios
--    Solo se permiten dos valores: 'hombres' (por defecto) y 'mujeres'.
--    Si la columna ya existe, este script no cambia su valor por defecto:
--    ejecuta también scripts/publico_objetivo_hombres.sql.
-- ----------------------------------------------------------------------------
alter table public.perfiles
  add column if not exists publico_objetivo text not null default 'hombres';

update public.perfiles
set publico_objetivo = 'hombres'
where publico_objetivo is null
   or publico_objetivo not in ('hombres', 'mujeres');

alter table public.perfiles
  drop constraint if exists perfiles_publico_objetivo_check;

alter table public.perfiles
  add constraint perfiles_publico_objetivo_check
  check (publico_objetivo in ('hombres', 'mujeres'));

alter table public.anuncios
  add column if not exists publico_objetivo text not null default 'hombres';

update public.anuncios
set publico_objetivo = 'hombres'
where publico_objetivo is null
   or publico_objetivo not in ('hombres', 'mujeres');

alter table public.anuncios
  drop constraint if exists anuncios_publico_objetivo_check;

alter table public.anuncios
  add constraint anuncios_publico_objetivo_check
  check (publico_objetivo in ('hombres', 'mujeres'));

-- ----------------------------------------------------------------------------
-- 2. Límite de anuncios por plan
--    NULL = sin límite. El plan Gratuito (precio 0) permite 1 anuncio.
-- ----------------------------------------------------------------------------
alter table public.planes
  add column if not exists limite_anuncios integer;

update public.planes
set limite_anuncios = 1
where precio = 0
  and limite_anuncios is null;

-- Los planes de pago no limitan la cantidad de anuncios comprados.
update public.planes
set limite_anuncios = null
where precio > 0;

alter table public.planes
  drop constraint if exists planes_limite_anuncios_check;

alter table public.planes
  add constraint planes_limite_anuncios_check
  check (limite_anuncios is null or limite_anuncios >= 1);

-- ----------------------------------------------------------------------------
-- 3. Trigger: evita saltarse el límite aunque se inserte directo por API
-- ----------------------------------------------------------------------------
create or replace function public.validar_limite_anuncios_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limite integer;
  v_total integer;
begin
  if new.plan_id is null then
    return new;
  end if;

  select limite_anuncios
  into v_limite
  from public.planes
  where id = new.plan_id;

  if v_limite is null then
    return new;
  end if;

  select count(*)
  into v_total
  from public.anuncios
  where usuario_id = new.usuario_id
    and plan_id = new.plan_id;

  if v_total >= v_limite then
    raise exception
      'limite_plan_alcanzado: tu plan actual permite % anuncio(s). Elige un plan de pago para publicar otro.',
      v_limite
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validar_limite_anuncios on public.anuncios;

create trigger trg_validar_limite_anuncios
before insert on public.anuncios
for each row execute function public.validar_limite_anuncios_plan();

-- ----------------------------------------------------------------------------
-- 4. Índices de apoyo (límite, filtros de audiencia y feed)
-- ----------------------------------------------------------------------------
create index if not exists idx_anuncios_usuario_plan
  on public.anuncios (usuario_id, plan_id);

create index if not exists idx_anuncios_publico_activo
  on public.anuncios (publico_objetivo, activo, vigente_hasta);

create index if not exists idx_anuncios_plan
  on public.anuncios (plan_id);

analyze public.anuncios;
analyze public.planes;
analyze public.perfiles;
