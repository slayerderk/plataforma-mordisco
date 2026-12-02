import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.is_anonymous) {
    return { error: NextResponse.json({ ok: false, error: 'No autenticado.' }, { status: 401 }) };
  }

  const { data: esAdmin } = await supabase.rpc('es_admin');

  if (!esAdmin) {
    return {
      error: NextResponse.json(
        { ok: false, error: 'No tienes permisos de administrador.' },
        { status: 403 }
      ),
    };
  }

  const service = createServiceClient();
  if (!service) {
    return {
      error: NextResponse.json(
        { ok: false, error: 'Falta SUPABASE_SERVICE_ROLE_KEY.' },
        { status: 500 }
      ),
    };
  }

  return { user, service };
}

export async function POST(request: NextRequest) {
  try {
    const context = await requireAdmin();
    if ('error' in context) return context.error;

    const { user, service } = context;
    const body = await request.json().catch(() => null);
    const usuarioId = String(body?.usuarioId || '');
    const accion = String(body?.accion || '');

    if (
      !usuarioId ||
      !['verificar', 'quitar_verificacion', 'hacer_admin', 'quitar_admin', 'desactivar', 'activar', 'eliminar'].includes(accion)
    ) {
      return NextResponse.json({ ok: false, error: 'Solicitud inválida.' }, { status: 400 });
    }

    if (usuarioId === user.id && ['quitar_admin', 'desactivar', 'eliminar'].includes(accion)) {
      return NextResponse.json(
        { ok: false, error: 'No puedes quitarte permisos, desactivarte o eliminarte a ti mismo.' },
        { status: 400 }
      );
    }

    const { data: target, error: targetError } = await service
      .from('perfiles')
      .select('id, rol, nombre_comercial')
      .eq('id', usuarioId)
      .maybeSingle();

    if (targetError) {
      return NextResponse.json({ ok: false, error: targetError.message }, { status: 500 });
    }
    if (!target) {
      return NextResponse.json({ ok: false, error: 'Usuario no encontrado.' }, { status: 404 });
    }

    const afectariaAdmin = target.rol === 'admin' && ['quitar_admin', 'desactivar', 'eliminar'].includes(accion);
    if (afectariaAdmin) {
      const { count } = await service
        .from('perfiles')
        .select('id', { count: 'exact', head: true })
        .eq('rol', 'admin');
      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { ok: false, error: 'No puedes dejar la plataforma sin administradores.' },
          { status: 400 }
        );
      }
    }

    if (accion === 'eliminar') {
      const { data: anuncios } = await service
        .from('anuncios')
        .select('id, fotos, audio_url')
        .eq('usuario_id', usuarioId);

      const ids = (anuncios || []).map((a: any) => a.id);
      if (ids.length > 0) {
        await service.from('pagos').delete().in('anuncio_id', ids);
        await service.from('comentarios').delete().in('anuncio_id', ids);
        await service.from('anuncio_etiquetas').delete().in('anuncio_id', ids);
        await service.from('anuncio_likes').delete().in('anuncio_id', ids);
        await service.from('favoritos').delete().in('anuncio_id', ids);
        await service.from('anuncio_visitas').delete().in('anuncio_id', ids);
        await service.from('anuncios').delete().in('id', ids);
      }

      await service.from('comentarios').delete().eq('usuario_id', usuarioId);
      await service.from('favoritos').delete().eq('usuario_id', usuarioId);
      await service.from('anuncio_likes').delete().eq('usuario_id', usuarioId);
      await service.from('anuncio_visitas').delete().eq('visitante_id', usuarioId);

      const { error: perfilDeleteError } = await service.from('perfiles').delete().eq('id', usuarioId);
      if (perfilDeleteError) {
        return NextResponse.json({ ok: false, error: perfilDeleteError.message }, { status: 500 });
      }

      await service.auth.admin.deleteUser(usuarioId);
      return NextResponse.json({ ok: true, eliminado: true });
    }

    const cambios: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (accion === 'verificar') cambios.telefono_verificado = true;
    if (accion === 'quitar_verificacion') cambios.telefono_verificado = false;
    if (accion === 'hacer_admin') cambios.rol = 'admin';
    if (accion === 'quitar_admin') cambios.rol = 'ofertante';
    if (accion === 'desactivar') cambios.rol = 'inactivo';
    if (accion === 'activar') cambios.rol = 'ofertante';

    const { error } = await service.from('perfiles').update(cambios).eq('id', usuarioId);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    if (accion === 'desactivar') {
      await service
        .from('anuncios')
        .update({ activo: false, updated_at: new Date().toISOString() })
        .eq('usuario_id', usuarioId);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: 'Error interno.' }, { status: 500 });
  }
}
