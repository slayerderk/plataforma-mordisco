-- ============================================================================
-- MORDISCO - RECUPERACIÓN DE CONTRASEÑA POR WHATSAPP
-- Ejecutar en Supabase SQL Editor con usuario administrador.
-- La tabla solo es accesible por service_role (servidor). El navegador nunca
-- puede leer los hashes de los códigos temporales.
-- ============================================================================

create table if not exists public.recuperaciones_clave (
  telefono text primary key,
  codigo_hash text not null,
  expira timestamptz not null,
  intentos integer not null default 0,
  ultimo_envio timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.recuperaciones_clave enable row level security;

revoke all on table public.recuperaciones_clave from anon, authenticated;
grant all on table public.recuperaciones_clave to service_role;
