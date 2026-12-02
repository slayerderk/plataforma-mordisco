import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return NextResponse.redirect(new URL('/admin?tab=config', request.nextUrl.origin));
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const dias = Number(body?.dias);

    if (!Number.isInteger(dias) || dias < 0) {
      return NextResponse.json(
        { ok: false, error: 'Ingresa un número entero mayor o igual a 0.' },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'No autenticado' }, { status: 401 });
    }

    const { data: esAdmin } = await supabase.rpc('es_admin');

    if (!esAdmin) {
      return NextResponse.json({ ok: false, error: 'No es administrador' }, { status: 403 });
    }

    const { error } = await supabase
      .from('configuracion_admin')
      .update({ dias_espera_republicar: dias })
      .eq('id', 1);

    if (error) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo actualizar: ' + error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, dias_espera_republicar: dias });
  } catch {
    return NextResponse.json({ ok: false, error: 'Error interno' }, { status: 500 });
  }
}
