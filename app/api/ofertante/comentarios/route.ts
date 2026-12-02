import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

async function getContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.is_anonymous) {
    return { error: NextResponse.json({ ok: false, error: 'No autenticado.' }, { status: 401 }) };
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

export async function GET() {
  const context = await getContext();
  if ('error' in context) return context.error;

  const { user, service } = context;

  const { data: anuncios, error: adsError } = await service
    .from('anuncios')
    .select('id, titulo')
    .eq('usuario_id', user.id);

  if (adsError) {
    return NextResponse.json({ ok: false, error: adsError.message }, { status: 500 });
  }

  const ids = (anuncios || []).map((ad) => ad.id);

  if (ids.length === 0) {
    return NextResponse.json({ ok: true, anuncios: [], comentarios: [] });
  }

  const { data: comentarios, error } = await service
    .from('comentarios')
    .select(
      'id, anuncio_id, usuario_id, contenido, activo, created_at, anuncio:anuncios(titulo), usuario:perfiles(nombre_comercial)'
    )
    .in('anuncio_id', ids)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, anuncios: anuncios || [], comentarios: comentarios || [] });
}

export async function POST(request: NextRequest) {
  try {
    const context = await getContext();
    if ('error' in context) return context.error;

    const { user, service } = context;
    const body = await request.json().catch(() => null);
    const comentarioId = String(body?.comentarioId || '');
    const accion = String(body?.accion || '');

    if (!comentarioId || !['ocultar', 'mostrar', 'eliminar'].includes(accion)) {
      return NextResponse.json({ ok: false, error: 'Solicitud inválida.' }, { status: 400 });
    }

    const { data: comentario, error: comentarioError } = await service
      .from('comentarios')
      .select('id, anuncio_id')
      .eq('id', comentarioId)
      .maybeSingle();

    if (comentarioError || !comentario) {
      return NextResponse.json({ ok: false, error: 'Comentario no encontrado.' }, { status: 404 });
    }

    const { data: anuncio } = await service
      .from('anuncios')
      .select('id, usuario_id')
      .eq('id', comentario.anuncio_id)
      .maybeSingle();

    if (!anuncio || anuncio.usuario_id !== user.id) {
      return NextResponse.json(
        { ok: false, error: 'No puedes moderar comentarios de este anuncio.' },
        { status: 403 }
      );
    }

    if (accion === 'eliminar') {
      const { error } = await service.from('comentarios').delete().eq('id', comentarioId);
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    const { error } = await service
      .from('comentarios')
      .update({ activo: accion === 'mostrar' })
      .eq('id', comentarioId);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: 'Error interno.' }, { status: 500 });
  }
}
