-- ============================================================================
-- MORDISCO - CREAR / ASCENDER ADMIN (LOGIN CON CELULAR)
-- ============================================================================
-- Forma recomendada: npm run crear:admin (crea el usuario y el perfil).
-- Este SQL es alternativo/manual.
--
-- 1) En Supabase Dashboard > Authentication > Providers, habilita "Phone".
-- 2) En Authentication > Users > Add user > Phone, crea el usuario:
--      Celular: +51900000000   (o el de NEXT_PUBLIC_ADMIN_PHONE)
--      Clave:   Mordisco.*
--      Marca el teléfono como confirmado (Auto Confirm / phone_confirm).
-- 3) Ejecuta este script en Supabase SQL Editor.
-- ============================================================================

insert into public.perfiles (
  id,
  nombre_comercial,
  telefono,
  telefono_verificado,
  rol
)
select
  id,
  'Administrador',
  phone,
  true,
  'admin'
from auth.users
where phone = '+51900000000' -- cambia este número si usas otro NEXT_PUBLIC_ADMIN_PHONE
limit 1
on conflict (id) do update
set rol = 'admin',
    telefono_verificado = true,
    nombre_comercial = 'Administrador';
