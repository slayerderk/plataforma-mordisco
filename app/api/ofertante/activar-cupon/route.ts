import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { activarAnuncioConCupon } from '@/lib/pagos';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.is_anonymous) {
      return NextResponse.json({ ok: false, error: 'No autenticado.' }, { status: 401 });
    }

    const service = createServiceClient();
    if (!service) {
      return NextResponse.json(
        { ok: false, error: 'Falta SUPABASE_SERVICE_ROLE_KEY.' },
        { status: 500 }
      );
    }

    const body = await request.json().catch(() => null);
    const anuncioId = String(body?.anuncioId || '');
    const planId = String(body?.planId || '');
    const cuponCodigo = String(body?.cuponCodigo || '');
    const metodo = String(body?.metodo || 'yape');

    if (!anuncioId || !planId || !cuponCodigo.trim()) {
      return NextResponse.json(
        { ok: false, error: 'Faltan datos para activar el anuncio.' },
        { status: 400 }
      );
    }

    const { data: esAdmin } = await supabase.rpc('es_admin');

    const resultado = await activarAnuncioConCupon(service, {
      anuncioId,
      planId,
      cuponCodigo,
      metodo,
      usuarioId: user.id,
      esAdmin: Boolean(esAdmin),
    });

    if (!resultado.ok) {
      const status =
        resultado.error === 'not_found'
          ? 404
          : resultado.error === 'forbidden'
            ? 403
            : 400;
      return NextResponse.json({ ok: false, error: resultado.error }, { status });
    }

    return NextResponse.json({
      ok: true,
      pago_id: resultado.pagoId,
      vigente_hasta: resultado.vigenteHasta,
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Error interno.' }, { status: 500 });
  }
}
