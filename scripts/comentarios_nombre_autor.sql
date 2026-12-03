-- ============================================================================
-- MORDISCO - COMENTARIOS: NOMBRE OPCIONAL + LÍMITE ANTI-SPAM
-- Ejecutar una vez en el SQL Editor de Supabase.
--
-- * Agrega comentarios.nombre_autor (opcional, 1-40 caracteres).
-- * Limita a 1 comentario cada 30 segundos y 20 por día por usuario.
-- * Mantiene los comentarios anónimos: si nombre_autor es null, la app
--   muestra "Anónimo".
-- ============================================================================

alter table public.comentarios
  add column if not exists nombre_autor text;

alter table public.comentarios
  drop constraint if exists comentarios_nombre_autor_check;

alter table public.comentarios
  add constraint comentarios_nombre_autor_check
  check (
    nombre_autor is null
    or char_length(btrim(nombre_autor)) between 1 and 40
  );

comment on column public.comentarios.nombre_autor is
  'Nombre visible escrito por el autor. Null = comentario anónimo.';

-- Acelera los conteos del límite anti-spam por usuario.
create index if not exists idx_comentarios_usuario
  on public.comentarios(usuario_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Límite anti-spam: 1 comentario cada 30 segundos y 20 por día por usuario.
-- Se ejecuta como security definer para poder contar todos los comentarios
-- del usuario sin depender de las políticas RLS.
-- ----------------------------------------------------------------------------
create or replace function public.limitar_comentarios()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ultimo timestamptz;
  v_ultimas_24h integer;
begin
  select max(created_at)
    into v_ultimo
  from public.comentarios
  where usuario_id = new.usuario_id;

  if v_ultimo is not null and v_ultimo > now() - interval '30 seconds' then
    raise exception 'Espera 30 segundos antes de comentar de nuevo.';
  end if;

  select count(*)
    into v_ultimas_24h
  from public.comentarios
  where usuario_id = new.usuario_id
    and created_at >= now() - interval '24 hours';

  if v_ultimas_24h >= 20 then
    raise exception 'Alcanzaste el límite de 20 comentarios por día.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_limitar_comentarios on public.comentarios;

create trigger trg_limitar_comentarios
  before insert on public.comentarios
  for each row
  execute function public.limitar_comentarios();

revoke all on function public.limitar_comentarios() from public;

-- Refrescar el esquema expuesto por PostgREST para que tome la columna nueva.
notify pgrst, 'reload schema';
