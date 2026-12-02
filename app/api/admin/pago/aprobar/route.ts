import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { aprobarPago } from '@/lib/pagos';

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

    const body = await request.json().catch(() => null);
    const pagoId = String(body?.pagoId || '');

    if (!pagoId) {
      return NextResponse.json({ ok: false, error: 'Pago no indicado.' }, { status: 400 });
    }

    const resultado = await aprobarPago(service, pagoId, user.id, 'panel_admin');

    if (!resultado.ok) {
      const status = resultado.error === 'not_found' ? 404 : 400;
      return NextResponse.json({ ok: false, error: resultado.error }, { status });
    }

    return NextResponse.json({
      ok: true,
      success: true,
      pagoId: resultado.pagoId,
      vigente_hasta: resultado.vigenteHasta,
      already_approved: Boolean(resultado.yaAprobado),
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'Error interno.' }, { status: 500 });
  }
}
