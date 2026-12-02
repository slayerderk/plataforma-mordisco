import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

function storagePaths(fotos: unknown) {
  if (!Array.isArray(fotos)) return [];

  return fotos
    .map((foto) => {
      if (typeof foto !== 'string') return null;
      const marker = '/storage/v1/object/public/anuncios/';
      const index = foto.indexOf(marker);
      if (index === -1) return null;
      return decodeURIComponent(foto.slice(index + marker.length));
    })
    .filter((path): path is string => Boolean(path));
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const anuncioId = String(body?.anuncioId || '');

    if (!anuncioId) {
      return NextResponse.json({ ok: false, error: 'Anuncio no indicado.' }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.is_anonymous) {
      return NextResponse.json({ ok: false, error: 'No autenticado.' }, { status: 401 });
    }

    const { data: esAdmin } = await supabase.rpc('es_admin');
    if (!esAdmin) {
      return NextResponse.json(
        { ok: false, error: 'No tienes permisos de administrador.' },
        { status: 403 }
      );
    }

    const service = createServiceClient();
    if (!service) {
      return NextResponse.json(
        { ok: false, error: 'Falta SUPABASE_SERVICE_ROLE_KEY.' },
        { status: 500 }
      );
    }

    const { data: anuncio } = await service
      .from('anuncios')
      .select('id, fotos')
      .eq('id', anuncioId)
      .maybeSingle();

    if (!anuncio) {
      return NextResponse.json({ ok: false, error: 'Anuncio no encontrado.' }, { status: 404 });
    }

    await Promise.all([
      service.from('anuncio_etiquetas').delete().eq('anuncio_id', anuncioId),
      service.from('anuncio_likes').delete().eq('anuncio_id', anuncioId),
      service.from('favoritos').delete().eq('anuncio_id', anuncioId),
      service.from('comentarios').delete().eq('anuncio_id', anuncioId),
      service.from('anuncio_visitas').delete().eq('anuncio_id', anuncioId),
    ]);

    await service.from('pagos').delete().eq('anuncio_id', anuncioId);

    const { error } = await service.from('anuncios').delete().eq('id', anuncioId);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    const paths = storagePaths(anuncio.fotos);
    if (paths.length > 0) {
      await service.storage.from('anuncios').remove(paths);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: 'Error interno.' }, { status: 500 });
  }
}
