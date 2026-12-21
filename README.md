# Plataforma Mordisco

Directorio y plataforma de clasificados de servicios y talento en Perú, construida con Next.js 15, Tailwind CSS y Supabase.

## Requisitos previos

- Node.js 18+ y npm
- Proyecto en Supabase con las tablas, políticas RLS y buckets configurados

## Configuración local

1. Instala dependencias:

   ```bash
   npm install
   ```

2. Configura tus variables de entorno en `.env` (o `.env.local`, que tiene prioridad en Next.js y scripts) tomando `.env.example` como referencia:

   | Variable | Requerida | Uso |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Sí | URL del proyecto Supabase (cliente y servidor) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | Anon key pública de Supabase (cliente y servidor) |
   | `NEXT_PUBLIC_SITE_URL` | Recomendada | URL base para enlaces mágicos (`http://localhost:3000` en local) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Sí (para registro, OTP, admin, pagos, cupones y scripts) | Clave `service_role` desde Supabase Dashboard > Settings > API |
   | `OTP_HASH_SECRET` | Sí (para OTP y recuperación de clave) | Secreto HMAC aleatorio |
   | `OTP_SERVER_SECRET` | Opcional | Debe coincidir con `scripts/security_p0.sql` si se usa la RPC |
   | `NEXT_PUBLIC_ADMIN_PHONE` | Opcional | Celular asociado al usuario `admin` (por defecto `+51900000000`) |
   | `ADMIN_PASSWORD` | Opcional | Clave usada por `npm run crear:admin` (por defecto `Mordisco.*`) |
   | `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE` | Opcional en dev | Envío real de OTP/notificaciones por WhatsApp. En desarrollo, si no están configuradas, el código se devuelve como `debugCode` |
   | `WHATSAPP_ADMIN` | Opcional | Respaldo si `configuracion_admin.whatsapp_admin` está vacío |

   > **Nota:** Next.js solo expone al navegador variables con prefijo `NEXT_PUBLIC_`. Nombres como `SUPABASE_URL` o `SUPABASE_ANON_KEY` sin ese prefijo causarán el error `@supabase/ssr: Your project's URL and API key are required`.

3. Inicia el servidor de desarrollo:

   ```bash
   npm run dev
   ```

   Abre [http://localhost:3000](http://localhost:3000).

## Configuración de Supabase (checklist)

En Supabase Dashboard > Authentication > Providers:
- Habilita **Phone** (login por celular de ofertantes y admin).
- Habilita **Anonymous Sign-Ins** (likes, favoritos y comentarios de visitantes).

En Supabase Dashboard > Storage:
- Verifica los buckets `anuncios`, `comprobantes` y `configuracion` (y ejecuta `arreglar_storage_y_rls.sql`).

Orden sugerido de scripts SQL en Supabase SQL Editor (si el proyecto es nuevo):
1. Seeds de ubigeo (`seed_part1.sql`, `seed_distritos_sample.sql` o los completos)
2. `agregar_orden_etiquetas.sql`
3. `scripts/security_p0.sql` (reemplazar `CAMBIAR_OTP_SERVER_SECRET` si aplica)
4. `scripts/interacciones.sql`
5. `scripts/ofertante.sql`
6. `scripts/mejoras_pendientes.sql`
7. `scripts/otp_telefono_pendiente.sql`
8. `scripts/migracion_columnas_pendientes.sql`
9. `scripts/auth_recuperacion.sql`
10. `scripts/comentarios_nombre_autor.sql`
11. `scripts/planes_audiencia_limites.sql`
12. `scripts/publico_objetivo_hombres.sql`
13. `scripts/republicar_anuncio.sql`
14. `arreglar_storage_y_rls.sql`

## Scripts disponibles

- `npm run dev` — servidor de desarrollo
- `npm run build` — compilación de producción
- `npm run start` — servidor de producción
- `npm run lint` — ESLint
- `npm run typecheck` — verificación TypeScript (`tsc --noEmit`)
- `npm run crear:admin` — crea/actualiza el usuario administrador (requiere `SUPABASE_SERVICE_ROLE_KEY`)
